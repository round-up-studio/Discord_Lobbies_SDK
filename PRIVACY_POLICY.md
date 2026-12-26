# Privacy Policy

**Last Updated**: December 26, 2026

## Overview

Discord Lobbies SDK ("Extension") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, and protect your information.

## Information We Collect

### OAuth Tokens
- When you authenticate with Discord, the extension stores your access token and refresh token with VS Code's built-in Secret Storage API
- Tokens are only sent to Discord, and are not written to logs
- **Versions 0.0.6 and older** could write tokens to VS Code's log files on your computer. Version 0.0.7 ends those sign-ins and asks you to sign in again

### Discord User Data
- User ID and username (displayed in UI)
- Server/Guild information you're a member of
- Lobby information you create or join
- Messages you send and receive in lobbies and direct messages. The last 100 messages of a lobby are kept in VS Code's secret storage on your computer

### Local logs
- Command names, IDs and errors are written to VS Code's local logs, for debugging. Message texts, tokens and lobby secrets are not
- The extension sends no usage data to us

## How We Use Information

- **Authentication**: To authorize you with Discord's API
- **Functionality**: To display your servers, channels, and lobbies
- **Debugging**: To troubleshoot errors and improve the extension
- **No Tracking**: We do not track your activity outside the extension

## Data Storage

- All OAuth tokens are stored locally in VS Code's encrypted secret storage
- No data is transmitted to servers of ours. Versions 0.0.6 and older sent copies of messages to a relay server
- The extension talks to Discord only, through its app, its library and its official API

## Third-Party Services

- **Discord API**: The extension communicates directly with Discord's official API
- **VS Code**: The extension runs inside VS Code
- **No Analytics**: We do not use any analytics or telemetry services

## Security

- OAuth tokens are managed by VS Code's secure storage
- All API communication uses HTTPS

## Your Rights

- **Discord: Logout** ends the sign-in at Discord. You can also remove the app in Discord under User Settings > Authorized Apps
- Your data is not shared with anyone but Discord
- You have full control over what data the extension accesses

## Contact

For privacy concerns regarding this extension, visit the GitHub repository or contact the developer.

## Changes to This Policy

We may update this privacy policy. Continued use of the extension after changes constitutes acceptance.
