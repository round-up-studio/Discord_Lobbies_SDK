import * as vscode from 'vscode';
import axios from 'axios';
import { sdkAdapter } from './discordSDKSubprocess';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
/** Bumped when stored sign-ins from older versions must be replaced. */
const SIGN_IN_VERSION = 2;

export interface SignInData {
	access_token: string;
	refresh_token?: string;
	token_type?: string;
	expires_in: number;
}

interface StoredToken {
	accessToken: string;
	refreshToken: string;
	expiresAt: number;
	tokenType: string;
	version?: number;
}

	export class DiscordAuthManager {
		private context: vscode.ExtensionContext;
		constructor(context: vscode.ExtensionContext) {
			this.context = context;
		}

	/**
	 * Start OAuth2 authentication flow with automatic callback handling
	 * DISABLED - Using Discord SDK app authorization instead
	 */
	async authenticate(): Promise<boolean> {
		vscode.window.showInformationMessage('Authentication handled by Discord SDK - approve in Discord app');
		return true;
	}

	/**
	 * Store a sign-in from the helper in VS Code SecretStorage
	 */
	async storeSignIn(data: SignInData): Promise<void> {
		const storedToken: StoredToken = {
			accessToken: data.access_token,
			refreshToken: data.refresh_token || '',
			tokenType: data.token_type || 'Bearer',
			expiresAt: Date.now() + (data.expires_in * 1000),
			version: SIGN_IN_VERSION
		};
		await this.context.secrets.store('discord-token', JSON.stringify(storedToken));
	}

	/**
	 * Sign-ins stored by 0.0.6 and older could also be in VS Code's log files. End them at Discord.
	 * Tells the caller what happened, so the user can be asked to sign in again.
	 */
	async retireOldSignIn(): Promise<'none' | 'ended' | 'removed-locally'> {
		const stored = await this.readStored();
		if (!stored || (stored.version || 0) >= SIGN_IN_VERSION) {
			return 'none';
		}
		return await this.endSignIn(stored) ? 'ended' : 'removed-locally';
	}

	private async readStored(): Promise<StoredToken | undefined> {
		const text = await this.context.secrets.get('discord-token');
		if (!text) {
			return undefined;
		}
		try {
			const stored = JSON.parse(text) as StoredToken;
			return stored.accessToken ? stored : undefined;
		} catch {
			return undefined;
		}
	}

	/** Revoke at Discord, then forget locally. Returns false if Discord could not be reached. */
	private async endSignIn(stored: StoredToken): Promise<boolean> {
		let revoked = false;
		try {
			const appId = process.env.DISCORD_APP_ID || '';
			const sdkPath = await this.context.secrets.get('discord-sdk-path');
			await sdkAdapter.revokeToken(appId, stored.refreshToken || stored.accessToken, sdkPath);
			revoked = true;
		} catch (error) {
			console.warn('Could not end the sign-in at Discord:', (error as Error).message);
		}
		await this.context.secrets.delete('discord-token');
		await this.context.secrets.delete('discord-prev-token');
		return revoked;
	}

	/**
	 * Get the stored sign-in. When it has expired, `refreshToken` is set and the helper renews it
	 * directly with Discord while connecting.
	 */
	async getStoredToken(): Promise<{ accessToken: string; tokenType: number; expired: boolean; refreshToken?: string } | undefined> {
		const stored = await this.readStored();
		if (!stored) {
			return undefined;
		}
		const expired = Date.now() > stored.expiresAt - 5 * 60 * 1000;
		if (expired && !stored.refreshToken) {
			return undefined;
		}
		return {
			accessToken: stored.accessToken,
			tokenType: stored.tokenType === 'Bearer' ? 1 : 0,
			expired,
			refreshToken: expired ? stored.refreshToken : undefined
		};
	}

	/**
	 * Check if user is authenticated
	 */
	async isAuthenticated(): Promise<boolean> {
		const token = await this.getStoredToken();
		return !!token;
	}

	/**
	 * Authenticate with direct user token (not OAuth2)
	 * For user account integration with Gateway
	 */
	async authenticateWithToken(token: string): Promise<boolean> {
		try {
			await this.storeSignIn({ access_token: token, expires_in: 7 * 24 * 60 * 60 });
			vscode.window.showInformationMessage('✓ Authenticated with user token');
			return true;
		} catch (error) {
			console.error('Authentication with token failed:', error);
			vscode.window.showErrorMessage('Failed to authenticate: ' + (error as Error).message);
			return false;
		}
	}

	async getCurrentUser(token: string): Promise<any> {
		try {
			const response = await axios.get(`${DISCORD_API_BASE}/users/@me`, {
				headers: {
					'Authorization': `Bearer ${token}`
				}
			});
			return response.data;
		} catch (error) {
			if (axios.isAxiosError(error)) {
				const errorMsg = error.response?.data?.message || error.message;
				throw new Error('Failed to fetch user profile: ' + errorMsg);
			}
			throw new Error('Failed to fetch user profile: ' + (error as Error).message);
		}
	}

	/**
	 * Get user's guilds (servers)
	 */
	async getUserGuilds(token: string) {
		try {
			const response = await axios.get(`${DISCORD_API_BASE}/users/@me/guilds`, {
				headers: {
					'Authorization': `Bearer ${token}`
				}
			});
			return response.data;
		} catch (error) {
			if (axios.isAxiosError(error)) {
				const errorMsg = error.response?.data?.message || error.message;
				throw new Error('Failed to fetch guilds: ' + errorMsg);
			}
			throw new Error('Failed to fetch guilds: ' + (error as Error).message);
		}
	}

	/**
	 * Get guild channels
	 */
	async getGuildChannels(token: string, guildId: string) {
		try {
			const response = await axios.get(`${DISCORD_API_BASE}/guilds/${guildId}/channels`, {
				headers: {
					'Authorization': `Bearer ${token}`
				}
			});
			return response.data;
		} catch (error) {
			if (axios.isAxiosError(error)) {
				const errorMsg = error.response?.data?.message || error.message;
				throw new Error('Failed to fetch channels: ' + errorMsg);
			}
			throw new Error('Failed to fetch channels: ' + (error as Error).message);
		}
	}

	/**
	 * Get channel messages
	 */
	async getChannelMessages(token: string, channelId: string, limit: number = 50) {
		try {
			const response = await axios.get(
				`${DISCORD_API_BASE}/channels/${channelId}/messages?limit=${limit}`,
				{
					headers: {
						'Authorization': `Bearer ${token}`
					}
				}
			);
			return response.data;
		} catch (error) {
			if (axios.isAxiosError(error)) {
				const errorMsg = error.response?.data?.message || error.message;
				throw new Error('Failed to fetch messages: ' + errorMsg);
			}
			throw new Error('Failed to fetch messages: ' + (error as Error).message);
		}
	}

	/**
	 * Send a message to a channel
	 */
	async sendMessage(token: string, channelId: string, content: string) {
		try {
			const response = await axios.post(
				`${DISCORD_API_BASE}/channels/${channelId}/messages`,
				{ content },
				{
					headers: {
						'Authorization': `Bearer ${token}`,
						'Content-Type': 'application/json'
					}
				}
			);
			return response.data;
		} catch (error) {
			if (axios.isAxiosError(error)) {
				const errorMsg = error.response?.data?.message || error.message;
				throw new Error('Failed to send message: ' + errorMsg);
			}
			throw new Error('Failed to send message: ' + (error as Error).message);
		}
	}

	/**
	 * Log out: end the sign-in at Discord and remove it from this computer
	 */
	async logout(): Promise<void> {
		const stored = await this.readStored();
		const revoked = stored ? await this.endSignIn(stored) : true;
		await sdkAdapter.disconnect();
		if (revoked) {
			vscode.window.showInformationMessage('✓ Logged out from Discord');
		} else {
			vscode.window.showWarningMessage(
				'Logged out on this computer, but Discord could not be reached to end the sign-in. You can remove it in Discord under User Settings > Authorized Apps.'
			);
		}
	}
}
