import * as vscode from 'vscode';
import { DiagnosticsPanel } from './diagnosticsPanel';
import { sdkAdapter } from '../services/discordSDKSubprocess';
import { isDiscordAppRunning } from './discordAppCheck';

/**
 * Connection Tester
 * Validates that all Discord extension components are working
 */
export class ConnectionTester {
    private diagnostics = DiagnosticsPanel.getInstance();
    private context: vscode.ExtensionContext;

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
    }

    /**
     * Run full end-to-end test
     */
    async runFullTest(): Promise<{
        success: boolean;
        sdk: boolean;
        discordApp: boolean;
        connected: boolean;
        results: string[];
    }> {
        const results: string[] = [];
        
        this.diagnostics.section('Starting End-to-End Connection Test');

        // Test 1: SDK configuration
        const sdkOk = await this.testSDKConfiguration();
        results.push(`SDK Configuration: ${sdkOk ? '✅' : '❌'}`);

        // Test 2: Discord desktop app
        const appOk = await isDiscordAppRunning();
        results.push(`Discord app running: ${appOk ? '✅' : '❌'}`);

        // Test 3: signed in and connected through the helper
        const connected = sdkAdapter.isReady();
        results.push(`Connected to Discord: ${connected ? '✅' : '❌'}`);

        const success = sdkOk && connected;

        this.diagnostics.logInfo(`Test Results: ${success ? 'All tests passed ✅' : 'Some tests failed ❌'}`);
        results.forEach(r => this.diagnostics.logInfo(r));
        this.diagnostics.separator();

        return {
            success,
            sdk: sdkOk,
            discordApp: appOk,
            connected,
            results
        };
    }

    /**
     * Test SDK configuration - reads from VS Code secrets like the extension does
     */
    private async testSDKConfiguration(): Promise<boolean> {
        try {
            // Read from secrets (same as wizard/extension) instead of env var
            const sdkPath = await this.context.secrets.get('discord-sdk-path');
            
            if (!sdkPath) {
                this.diagnostics.logWarning('SDK Test', 'SDK path not configured in extension settings');
                return false;
            }

            const { existsSync } = require('fs');
            if (!existsSync(sdkPath)) {
                this.diagnostics.logWarning('SDK Test', `SDK path does not exist: ${sdkPath}`);
                return false;
            }

            const requiredDirs = ['include', 'lib', 'bin'];
            for (const dir of requiredDirs) {
                const dirPath = `${sdkPath}/${dir}`;
                if (!existsSync(dirPath)) {
                    this.diagnostics.logWarning('SDK Test', `Missing directory: ${dir}`);
                    return false;
                }
            }

            this.diagnostics.logInfo(`SDK configured correctly at: ${sdkPath}`);
            return true;
        } catch (e) {
            this.diagnostics.logError('SDK Test', e instanceof Error ? e.message : String(e));
            return false;
        }
    }

    /**
     * Get test report summary
     */
    async getTestReport(): Promise<string> {
        const test = await this.runFullTest();
        
        let report = '## Connection Test Report\n\n';
        report += `**Overall Status**: ${test.success ? '✅ PASS' : '❌ FAIL'}\n\n`;
        report += '### Test Results:\n';
        test.results.forEach(r => report += `- ${r}\n`);
        
        return report;
    }
}
