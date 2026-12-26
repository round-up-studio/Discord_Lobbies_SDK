import * as vscode from 'vscode';
import { DiscordClient } from '../gateway/discordClient';

interface MessageRecord {
  timestamp: Date;
  author: string;
  content: string;
  authorId: string;
}

/**
 * Provides a chat interface in the editor for Direct Messages
 * Shows the chat as a read-only document that exists in memory only. Not an Output Channel: VS Code
 * writes those to its log files, and chats do not belong there.
 */
export class ChatViewProvider implements vscode.TextDocumentContentProvider {
  private static readonly scheme = 'discord-chat';
  private readonly changed = new vscode.EventEmitter<vscode.Uri>();
  readonly onDidChange = this.changed.event;
  private discordClient: DiscordClient | null = null;
  private messageHistory: Map<string, MessageRecord[]> = new Map();
  private chats: Map<string, { uri: vscode.Uri; text: string }> = new Map();
  private currentUser: any = null;
  private currentChatFriendId: string | null = null;

  public setDiscordClient(client: DiscordClient): void {
    this.discordClient = client;
    this.currentUser = client.getCurrentUser();
    
    // Listen for incoming messages
    client.onMessage((message: any) => {
      this.handleIncomingMessage(message);
    });
  }

  /**
   * Handle incoming message from Discord
   */
  private handleIncomingMessage(message: any): void {
    // For DMs, channel_id is the sender's user ID
    const friendId = message.channel_id;
    const authorName = message.author?.username || 'Unknown';
    const authorId = message.author?.id || friendId;
    const content = message.content;

    console.log(`[ChatViewProvider] Message received:`, { friendId, authorName, contentLen: content?.length, currentChat: this.currentChatFriendId });

    // Add to message history
    this.addMessage(friendId, authorName, content, authorId);

    // If chat is open for this friend, refresh the display
    if (this.currentChatFriendId === friendId) {
      console.log(`[ChatViewProvider] Refreshing chat for open friend: ${friendId}`);
      this.refreshChatDisplay(friendId, authorName);
    } else {
      console.log(`[ChatViewProvider] Chat not open for this friend. Current: ${this.currentChatFriendId}, Incoming: ${friendId}`);
    }
  }

  /**
   * Main entry point - open chat for a friend
   */
  async openChat(friendId: string, friendName: string): Promise<void> {
    if (!this.discordClient) {
      vscode.window.showErrorMessage('Discord not connected');
      return;
    }

    try {
      // Track which chat is currently open
      this.currentChatFriendId = friendId;

      if (!this.chats.has(friendId)) {
        const uri = vscode.Uri.from({ scheme: ChatViewProvider.scheme, path: `/${friendId}/💬 ${friendName.replace(/[\\/]/g, '_')}` });
        this.chats.set(friendId, { uri, text: '' });
      }

      // Display chat header
      this.refreshChatDisplay(friendId, friendName);

      const document = await vscode.workspace.openTextDocument(this.chats.get(friendId)!.uri);
      await vscode.window.showTextDocument(document, { preview: false, preserveFocus: true });

      // Offer to send message
      await this.promptSendMessage(friendId, friendName);
    } catch (err) {
      vscode.window.showErrorMessage(`Failed to open chat: ${err}`);
    }
  }

  /** Text of a chat document */
  provideTextDocumentContent(uri: vscode.Uri): string {
    const friendId = uri.path.split('/')[1];
    return this.chats.get(friendId)?.text || 'Open this chat again from the Discord sidebar.';
  }

  /**
   * Rebuild the text of a chat
   */
  private refreshChatDisplay(friendId: string, friendName: string): void {
    const chat = this.chats.get(friendId);
    if (!chat) return;

    const messages = this.messageHistory.get(friendId) || [];
    const lines = [`Chat with ${friendName}`, ''];
    if (messages.length === 0) {
      lines.push('No messages yet. Start a conversation!');
    }
    for (const msg of messages) {
      lines.push(`[${msg.timestamp.toLocaleTimeString()}] ${msg.author}:`, msg.content, '');
    }
    chat.text = lines.join('\n');
    this.changed.fire(chat.uri);
  }

  /**
   * Prompt user to send a message
   */
  private async promptSendMessage(friendId: string, friendName: string): Promise<void> {
    const message = await vscode.window.showInputBox({
      prompt: `Message to ${friendName}`,
      placeHolder: 'Type your message... (or press Escape to cancel)',
      ignoreFocusOut: false
    });

    if (message && message.trim()) {
      try {
        await this.discordClient!.sendUserMessage(friendId, message);
        
        // Add to message history
        this.addMessage(friendId, this.currentUser?.username || 'You', message, this.currentUser?.id || 'self');
        
        // Refresh chat display
        this.refreshChatDisplay(friendId, friendName);
        
        // Prompt again for continuous chat
        await this.promptSendMessage(friendId, friendName);
      } catch (err) {
        vscode.window.showErrorMessage(`Failed to send message: ${err}`);
      }
    }
  }

  /**
   * Register provider with VS Code
   */
  static register(context: vscode.ExtensionContext, provider: ChatViewProvider): void {
    context.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider(ChatViewProvider.scheme, provider));
  }

  /**
   * Add message to history
   */
  private addMessage(friendId: string, author: string, content: string, authorId: string): void {
    if (!this.messageHistory.has(friendId)) {
      this.messageHistory.set(friendId, []);
    }

    this.messageHistory.get(friendId)!.push({
      timestamp: new Date(),
      author,
      content,
      authorId
    });
  }
}
