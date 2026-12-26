/**
 * Discord Subprocess Client
 * 
 * Launches and communicates with the Rust Discord server via JSON over stdio.
 * No Node.js native modules, no FFI - just clean subprocess IPC!
 */

import * as path from 'path';
import * as fs from 'fs';
import { spawn, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';

interface DiscordRequest {
    id: number;
    command: string;
    args?: Record<string, any>;
}

interface DiscordResponse {
    id: number;
    success: boolean;
    result?: any;
    error?: string;
}

/** Rust target folders that can hold a helper for this computer, in order of preference. */
const HELPER_TARGETS: Record<string, string[]> = {
    'linux-x64': ['release', 'x86_64-unknown-linux-gnu/release'],
    'linux-arm64': ['aarch64-unknown-linux-gnu/release'],
    'win32-x64': ['release', 'x86_64-pc-windows-msvc/release'],
    'win32-arm64': ['aarch64-pc-windows-msvc/release', 'release'],
    'darwin-x64': ['x86_64-apple-darwin/release'],
    'darwin-arm64': ['aarch64-apple-darwin/release'],
};

const SDK_LIBRARY = process.platform === 'win32' ? 'discord_partner_sdk.dll'
    : process.platform === 'darwin' ? 'libdiscord_partner_sdk.dylib'
    : 'libdiscord_partner_sdk.so';

/** Extension folder: the closest parent folder that holds rust-native. */
function extensionRoot(): string {
    let dir = __dirname;
    while (!fs.existsSync(path.join(dir, 'rust-native'))) {
        const parent = path.dirname(dir);
        if (parent === dir) {
            throw new Error('The extension files are incomplete. Please install the extension again.');
        }
        dir = parent;
    }
    return dir;
}

/** Find the helper program for this computer, or explain why there is none. */
export function findHelper(): string {
    const platform = `${process.platform}-${process.arch}`;
    const name = process.platform === 'win32' ? 'lobbies-sdk.exe' : 'lobbies-sdk';
    const target = path.join(extensionRoot(), 'rust-native', 'target');
    const found = (HELPER_TARGETS[platform] || [])
        .map(folder => path.join(target, folder, name))
        .find(file => fs.existsSync(file));
    if (!found) {
        throw new Error(`This extension does not support this computer yet (${platform}). It runs on 64-bit Windows and 64-bit Linux.`);
    }
    return found;
}

/**
 * Find the folder with Discord's library: a folder chosen by the user, DISCORD_SDK_PATH, the copy that
 * comes with the extension, or an unpacked SDK next to it.
 */
export function findSDKLibrary(chosenPath?: string | null): string {
    const root = extensionRoot();
    const inside = process.platform === 'win32' ? ['bin/release', 'lib/release'] : ['lib/release'];
    const candidates: string[] = [];
    for (const dir of [chosenPath, process.env.DISCORD_SDK_PATH]) {
        if (dir) {
            candidates.push(dir, ...inside.map(sub => path.join(dir, sub)), ...inside.map(sub => path.join(dir, 'discord_social_sdk', sub)));
        }
    }
    candidates.push(path.join(root, 'native', 'build', 'Release'));
    const unpacked = fs.readdirSync(root).filter(entry => entry.startsWith('DiscordSocialSdk-')).sort().reverse();
    for (const dir of unpacked) {
        candidates.push(...inside.map(sub => path.join(root, dir, 'discord_social_sdk', sub)), ...inside.map(sub => path.join(root, dir, sub)));
    }
    const found = candidates.find(dir => fs.existsSync(path.join(dir, SDK_LIBRARY)));
    if (!found) {
        throw new Error(`Discord's library (${SDK_LIBRARY}) was not found. Please install the extension again.`);
    }
    return found;
}

/**
 * Last line of defence: the helper must never print sign-in data, but anything that looks like it is
 * masked before a line can reach a log.
 */
export function redact(text: string): string {
    return text
        .replace(/\b(access|refresh|access_token|refresh_token|token|code|secret|verifier)(["']?\s*[=:]\s*["']?)[^\s,"'}]{8,}/gi, '$1$2***')
        .replace(/\b[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_.-]{16,}/g, '***');
}

export class DiscordSubprocess extends EventEmitter {
    private process: ChildProcess | null = null;
    private requestId = 0;
    private pendingRequests = new Map<number, (resp: DiscordResponse) => void>();
    private sdkPath: string | null;

    constructor(sdkPath?: string) {
        super();
        this.sdkPath = sdkPath || null;
    }

    /** Answer every waiting command, so nothing hangs when the helper is gone. */
    private failPending(reason: string): void {
        const waiting = [...this.pendingRequests.entries()];
        this.pendingRequests.clear();
        for (const [id, callback] of waiting) {
            callback({ id, success: false, error: reason });
        }
    }

    /**
     * Launch the subprocess
     */
    async start(): Promise<void> {
        // Kill any existing process and wait for it to exit
        if (this.process) {
            console.log('[DiscordSubprocess] Killing existing process...');
            try {
                this.process.kill('SIGTERM');
                // Wait for process to exit to ensure clean state
                await new Promise<void>((resolve) => {
                    const exitHandler = () => resolve();
                    this.process?.once('exit', exitHandler);
                    // Fallback timeout
                    setTimeout(() => {
                        this.process?.removeListener('exit', exitHandler);
                        resolve();
                    }, 1000);
                });
            } catch (e) {
                console.warn('[DiscordSubprocess] Error killing process:', e);
            }
            this.process = null;
            this.failPending('The Discord helper was restarted');
        }

        return new Promise((resolve, reject) => {
            try {
                const binaryPath = findHelper();
                console.log(`[DiscordSubprocess] Starting: ${binaryPath}`);
                if (process.platform !== 'win32') {
                    // Unpacking an extension can lose the "may be run" permission
                    try {
                        fs.accessSync(binaryPath, fs.constants.X_OK);
                    } catch {
                        fs.chmodSync(binaryPath, 0o755);
                    }
                }

                // Set up environment with Discord SDK library path
                const env = { ...process.env };
                
                const discordSdkLib = findSDKLibrary(this.sdkPath);
                if (process.platform === 'linux') {
                    env.LD_LIBRARY_PATH = `${discordSdkLib}:${env.LD_LIBRARY_PATH || ''}`;
                } else if (process.platform === 'win32') {
                    // The environment can hold this as "Path"; setting a second "PATH" would lose the first
                    const key = Object.keys(env).find(name => name.toUpperCase() === 'PATH') || 'PATH';
                    env[key] = `${discordSdkLib};${env[key] || ''}`;
                } else if (process.platform === 'darwin') {
                    env.DYLD_LIBRARY_PATH = `${discordSdkLib}:${env.DYLD_LIBRARY_PATH || ''}`;
                }

                const child = spawn(binaryPath, [], {
                    stdio: ['pipe', 'pipe', 'pipe'],
                    env: env,
                });
                this.process = child;
                
                // Prevent stdin from closing prematurely
                this.process.stdin!.on('error', (err) => {
                    console.error('[DiscordSubprocess] stdin error:', err);
                });
                
                let recentStderr = '';
                let stdoutBuffer = '';

                // Handle stdout (responses from Rust)
                this.process.stdout!.on('data', (data: Buffer) => {
                    // A chunk can end in the middle of a line, so keep the rest for the next one
                    stdoutBuffer += data.toString();
                    const lines = stdoutBuffer.split('\n');
                    stdoutBuffer = lines.pop() || '';
                    for (const line of lines) {
                        if (!line.trim()) continue;
                        try {
                            const resp = JSON.parse(line);
                            if (resp.event === 'token') {
                                this.emit('sdk-token', {
                                    access_token: resp.data.access_token,
                                    refresh_token: resp.data.refresh_token || '',
                                    token_type: resp.data.type_value === 1 ? 'Bearer' : 'Unknown',
                                    expires_in: resp.data.expires_in,
                                    type_value: resp.data.type_value
                                });
                                continue;
                            }
                            const callback = this.pendingRequests.get(resp.id);
                            if (callback) {
                                this.pendingRequests.delete(resp.id);
                                callback(resp);
                            } else {
                                console.warn(`[DiscordSubprocess] No callback found for id=${resp.id}`);
                            }
                        } catch (e) {
                            console.error(`[DiscordSubprocess] Could not read a helper response (${line.length} characters)`);
                        }
                    }
                });

                // Handle stderr - progress lines from the helper
                this.process.stderr!.on('data', (data: Buffer) => {
                    const msg = redact(data.toString());
                    recentStderr = (recentStderr + msg).slice(-2000);
                    const isPolling = /(get_user_messages|get_message_events|Getting user messages|GetUserMessages|No messages in response|Fetched \d+ messages|Sending response:)/.test(msg);
                    if (!isPolling) {
                        console.log('[DiscordSubprocess]', msg.trimEnd());
                    }
                });

                // Handle exit
                child.on('exit', (code: number | null, signal: string | null) => {
                    console.warn(`[DiscordSubprocess] Exited with code: ${code}, signal: ${signal}`);
                    if (code && recentStderr) {
                        console.error('[DiscordSubprocess] Last helper output:', recentStderr);
                    }
                    const hex = code && code > 255 ? ` (0x${code.toString(16).toUpperCase()})` : '';
                    const reason = `The Discord helper stopped${code ? `, code ${code}${hex}` : ''}.`;
                    if (this.process === child) {
                        this.process = null;
                        this.failPending(reason);
                        this.emit('exit', code);
                    }
                    clearTimeout(started);
                    reject(new Error(reason)); // no effect once start() has finished
                });

                // Handle error
                child.on('error', (err: Error) => {
                    console.error('[DiscordSubprocess] Error:', err);
                    clearTimeout(started);
                    reject(err);
                });

                // A missing library or a wrong build ends the helper at once; if it is still there, it runs
                const started = setTimeout(() => {
                    console.log('[DiscordSubprocess] Started successfully');
                    resolve();
                }, 400);
            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Send a command and wait for response
     * 
     * Timeout: 240s for initialize (includes waiting for the user to approve in Discord), 20s for lobby creation, 15s for other commands
     */
    private async sendCommand(command: string, args?: Record<string, any>): Promise<DiscordResponse> {
        return new Promise((resolve, reject) => {
            if (!this.process) {
                reject(new Error('Subprocess not running'));
                return;
            }

            const id = ++this.requestId;
            const req: DiscordRequest = { id, command, args };

            // Short timeout for synchronous commands, longer for callback-based operations
            const syncCommands = ['get_lobby_ids', 'get_guild_channels', 'get_guilds', 'get_relationships', 'get_message'];
            const timeout = command === 'initialize' ? 240000 : command === 'create_lobby' ? 20000 : syncCommands.includes(command) ? 5000 : 15000;
            
            const timeoutId = setTimeout(() => {
                this.pendingRequests.delete(id);
                console.error(`[DiscordSubprocess] ⏱️ TIMEOUT after ${timeout}ms: ${command}`);
                reject(new Error(`Command timeout: ${command} (${timeout}ms)`));
            }, timeout);

            this.pendingRequests.set(id, (resp) => {
                clearTimeout(timeoutId);
                resolve(resp);
            });

            try {
                const jsonStr = JSON.stringify(req) + '\n';
                // Skip verbose logging for continuous polling commands
                const silentCommands = ['get_message_events', 'get_user_messages'];
                if (!silentCommands.includes(command)) {
                    console.log(`[DiscordSubprocess] Sending command: ${command} (id=${id}, timeout=${timeout}ms)`);
                }
                this.process.stdin!.write(jsonStr, (err) => {
                    if (err) {
                        console.error(`[DiscordSubprocess] Write error for ${command}:`, err);
                        this.pendingRequests.delete(id);
                        clearTimeout(timeoutId);
                        reject(err);
                    } else {
                        if (!silentCommands.includes(command)) {
                            console.log(`[DiscordSubprocess] Command ${command} written to stdin`);
                        }
                    }
                });
            } catch (error) {
                this.pendingRequests.delete(id);
                clearTimeout(timeoutId);
                reject(error);
            }
        });
    }

    /**
     * Execute a generic command
     */
    async executeCommand(command: string, args?: Record<string, any>): Promise<any> {
        try {
            const resp = await this.sendCommand(command, args);
            if (resp.success) {
                return resp.result;
            } else {
                throw new Error(resp.error || `Command failed: ${command}`);
            }
        } catch (error) {
            console.error(`[DiscordSubprocess] Command error (${command}):`, error);
            throw error;
        }
    }

    /**
     * Initialize Discord connection with app ID and token
     */
    async initialize(appId: string, token: string, refreshToken?: string): Promise<void> {
        const resp = await this.sendCommand('initialize', {
            app_id: appId,
            token,
            refresh_token: refreshToken || ''
        });
        if (!resp.success) {
            throw new Error(resp.error || 'Discord did not accept the connection');
        }
    }

    /**
     * End a sign-in at Discord, so its tokens stop working
     */
    async revokeToken(appId: string, token: string): Promise<void> {
        const resp = await this.sendCommand('revoke_token', { app_id: appId, token });
        if (!resp.success) {
            throw new Error(resp.error || 'Discord did not end the sign-in');
        }
    }

    /**
     * Get current user
     */
    async getCurrentUser(): Promise<{ user_id: string; username: string } | null> {
        try {
            const resp = await this.sendCommand('get_user');
            return resp.success && resp.result ? resp.result : null;
        } catch (error) {
            console.error('[DiscordSubprocess] Get user error:', error);
            return null;
        }
    }

    /**
     * Get channels
     */
    async getChannels(): Promise<Array<{ id: string; name: string }>> {
        try {
            const resp = await this.sendCommand('get_channels');
            return resp.success && resp.result?.channels ? resp.result.channels : [];
        } catch (error) {
            console.error('[DiscordSubprocess] Get channels error:', error);
            return [];
        }
    }

    /**
     * Send message
     */
    async sendMessage(channelId: string, content: string): Promise<boolean> {
        try {
            const resp = await this.sendCommand('send_message', { channel_id: channelId, content });
            return resp.success;
        } catch (error) {
            console.error('[DiscordSubprocess] Send message error:', error);
            return false;
        }
    }

    /**
     * Set activity
     */
    async setActivity(state: string, details: string, image: string): Promise<boolean> {
        try {
            const resp = await this.sendCommand('set_activity', { state, details, image });
            return resp.success;
        } catch (error) {
            console.error('[DiscordSubprocess] Set activity error:', error);
            return false;
        }
    }

    /**
     * Get messages from a lobby
     */
    async getLobbyMessages(lobbyId: string, limit: number = 50): Promise<any[]> {
        try {
            const resp = await this.sendCommand('get_lobby_messages', { 
                lobby_id: lobbyId,
                limit: limit
            });
            return resp.success && resp.result?.messages ? resp.result.messages : [];
        } catch (error) {
            console.error('[DiscordSubprocess] Get lobby messages error:', error);
            return [];
        }
    }

    /**
     * Get a specific message by ID
     */
    async getMessage(messageId: string): Promise<any | null> {
        try {
            const resp = await this.sendCommand('get_message', { 
                message_id: messageId
            });
            return resp.success ? resp.result : null;
        } catch (error) {
            console.error('[DiscordSubprocess] Get message error:', error);
            return null;
        }
    }

    /**
     * Get pending message events (real-time)
     */
    async getMessageEvents(): Promise<any[]> {
        try {
            const resp = await this.sendCommand('get_message_events', {});
            return resp.success ? (resp.result?.messages || []) : [];
        } catch (error) {
            console.error('[DiscordSubprocess] Get message events error:', error);
            return [];
        }
    }

    /**
     * Get messages from a specific user/recipient
     */
    async getUserMessages(recipientId: string, limit: number = 50): Promise<any[]> {
        try {
            const resp = await this.sendCommand('get_user_messages', {
                recipient_id: recipientId,
                limit: limit,
            });
            return resp.success ? (resp.result?.messages || []) : [];
        } catch (error) {
            console.error('[DiscordSubprocess] Get user messages error:', error);
            return [];
        }
    }

    /**
     * Disconnect
     */
    async disconnect(): Promise<void> {
        try {
            if (this.process && this.process.pid) {
                console.log('[DiscordSubprocess] Disconnecting - killing subprocess to reset SDK state...');
                this.process.kill('SIGTERM');
                // Wait for process to exit
                await new Promise<void>((resolve) => {
                    const exitHandler = () => resolve();
                    this.process?.once('exit', exitHandler);
                    setTimeout(() => {
                        this.process?.removeListener('exit', exitHandler);
                        resolve();
                    }, 500);
                });
            }
        } catch (error) {
            console.warn('[DiscordSubprocess] Error during disconnect:', error);
        }
        this.process = null;
        this.failPending('Disconnected from Discord');
    }
}

export default DiscordSubprocess;
