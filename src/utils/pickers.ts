import * as vscode from 'vscode';
import { DiscordClient } from '../gateway/discordClient';

/** Let the user pick one of their Discord friends. */
export async function pickFriend(client: DiscordClient | null, placeHolder: string): Promise<{ id: string; username: string } | undefined> {
    if (!client || !client.isConnected()) {
        vscode.window.showErrorMessage('Discord not connected. Please authenticate first.');
        return undefined;
    }
    const friends = await client.fetchFriends();
    if (!friends || friends.length === 0) {
        vscode.window.showInformationMessage('No Discord friends found.');
        return undefined;
    }
    const picked = await vscode.window.showQuickPick(
        friends.map((f: any) => ({ label: f.username as string, id: f.id as string })),
        { placeHolder }
    );
    return picked && { id: picked.id, username: picked.label };
}

/** Let the user pick one of the lobbies they are in. The current lobby is listed first, by its title. */
export async function pickLobby(client: DiscordClient | null, context: vscode.ExtensionContext | undefined, placeHolder: string): Promise<string | undefined> {
    if (!client || !client.isConnected()) {
        vscode.window.showErrorMessage('Discord not connected. Please authenticate first.');
        return undefined;
    }
    const ids = (await client.getLobbyIds()) || [];
    if (ids.length === 0) {
        vscode.window.showInformationMessage('You are not in a lobby. Create or join one first.');
        return undefined;
    }
    const current = context?.workspaceState.get<any>('currentLobby');
    const items = ids.map(id => ({
        label: id === current?.id ? current.title || 'Current lobby' : `Lobby ${id}`,
        description: id,
        id
    }));
    items.sort((a, b) => Number(b.id === current?.id) - Number(a.id === current?.id));
    return (await vscode.window.showQuickPick(items, { placeHolder }))?.id;
}
