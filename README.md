<a href="#install"><img src="media/banner.jpg" width="100%" alt="Discord Lobbies SDK: Discord inside VS Code"></a>

<h1 align="center">Discord Lobbies SDK</h1>

<p align="center"><strong>Chat, voice and coding lobbies with your Discord friends, without leaving VS Code.</strong></p>

<p align="center">
  <strong><a href="#install">Install the extension →</a></strong> &nbsp; · &nbsp;
  <a href="#what-gets-shared">What gets shared</a> &nbsp; · &nbsp;
  <a href="DEVELOPER_NOTES.md">Developer notes</a>
</p>

## Do you use Discord while you code?

Stop switching windows. Answer a friend, hop into a voice channel and send your team the exact lines you are stuck on, all from the VS Code sidebar.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Reply without switching windows</strong>
      <p>A notification shows who messaged you and the first 80 characters. Click <strong>Reply</strong> and answer right in VS Code.</p>
    </td>
    <td width="50%" valign="top">
      <strong>Talk from the editor</strong>
      <p>Connect to your lobby's voice, mute your microphone or turn off audio from the Command Palette.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Code together in lobbies</strong>
      <p>Create a lobby, invite friends, talk in Lobby Chat and connect to the lobby's voice.</p>
    </td>
    <td width="50%" valign="top">
      <strong>Share the exact lines</strong>
      <p>Send a code snippet with syntax highlighting. Your team opens it in Shared Code and copies it with one click.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Your servers in the sidebar</strong>
      <p>Browse your Discord servers and channels, voice channels and direct messages without opening Discord.</p>
    </td>
    <td width="50%" valign="top">
      <strong>Show what you're coding, or nothing at all</strong>
      <p>Rich Presence shares nothing until you say so. Turn on the file, line, project, lobby or voice status one at a time.</p>
    </td>
  </tr>
</table>

## Install

**You need**

- The **Discord desktop app**, running. Every feature talks to it.
- **VS Code 1.80** or newer.
- **64-bit Windows** (10 or newer) or **64-bit Linux**. There is no Mac version yet.

Nothing else to download: Discord's library comes with the extension.

**1. Install the extension.** Download [`lobbies-sdk-0.0.7.vsix`](lobbies-sdk-0.0.7.vsix) from this repository. In VS Code, open the Extensions view, click **⋯** and choose **Install from VSIX...**. Or run:

```sh
code --install-extension lobbies-sdk-0.0.7.vsix
```

**2. Sign in.** Make sure the Discord desktop app is running, then:

1. Open the Command Palette (`Ctrl+Shift+P`).
2. Run **Discord: Authenticate**. The window reloads once.
3. Approve the request that opens in the Discord app.

**3. Choose what to share.** Open the **Rich Presence** panel in the Discord sidebar. Everything is off by default:

- **Show File Name**: the file you're editing
- **Show Line Number**: your current line
- **Show Project Name**: your workspace name
- **Show Lobby Name**: the lobby you're in
- **Show Voice Channel**: your voice channel status

### Upgrading from 0.0.6 or older

**Please update to 0.0.7 and sign in again.** Older versions could write your Discord sign-in to VS Code's log files on your computer, and sent copies of messages through a relay server. Version 0.0.7 does neither. On its first start it ends the old sign-in and asks you for a new one.

The old log files stay on your computer until VS Code clears them. Do not share them. You can delete them yourself: run **Developer: Open Logs Folder**, go up one level and remove the older folders.

## Messaging

**Receiving**

- **Real-time notifications** when friends message you
- **Friend names** instead of user IDs
- **Message preview**: the first 80 characters in the notification
- **Quick reply**: click **Reply** to answer straight away

**Sending**

- **Direct messages** to friends from VS Code
- **Lobby messages** to your coding team
- **Code sharing** with syntax highlighting

## What gets shared?

With Rich Presence on, Discord sees:

- File name and line number (if enabled)
- Programming language (if enabled)
- Project name (if enabled)
- Lobby and voice status (if enabled)

Messages and code go to a friend or a lobby only when you send them, and only through Discord. Nothing passes through our servers.

Your sign-in is kept in VS Code's encrypted secret storage and is only ever sent to Discord. See the [Privacy Policy](PRIVACY_POLICY.md) and [Terms of Use](TERMS_OF_USE.md).

## Troubleshooting

**Rich Presence is not showing in Discord**
- Make sure the Discord desktop app is running.
- Check the Rich Presence panel: every setting starts OFF.
- Restart VS Code and Discord.

**Can't connect to lobby voice**
- The Discord app must be running.
- Join or create a lobby first.
- Make sure your microphone works.

**Authentication failed**
- Run **Discord: Logout**, then **Discord: Authenticate** again.
- Run **Discord: Test Connection** from the Command Palette to check the link.

**Not receiving messages**
- Confirm the Discord desktop app is running.
- Check that you're signed in and online.
- Check that friends are messaging the account you signed in with.

**Sending or joining suddenly fails for everyone**
- Discord limits new apps to a small number of messages and lobbies every two hours. Try again later.

## How it's built

**Rust + Discord Social SDK**, for native performance:

- A Rust subprocess talks to the Discord Social SDK over FFI
- Messages arrive through Discord's own library, with no server of ours in between
- Your sign-in passes from the subprocess to VS Code's secret storage, and never into a log

The full architecture, build steps and SDK setup are in [Developer Notes](DEVELOPER_NOTES.md). What's next is in the [Roadmap](ROADMAP.md).

## More from Round Up Studio

[Play SECTOR](https://thesector.games/) · [Fluff Avatar](https://github.com/round-up-studio/3D-GPU-Fur-Simulation) · [ScrapVR](https://github.com/round-up-studio/ScrapVR) · [Godot Grass Blades](https://github.com/round-up-studio/Godot-Grass-Blades) · [All projects](https://github.com/round-up-studio)

<sub>A community project by <a href="https://roundup.studio/">Round Up Studio</a>. Not made or endorsed by Discord. Discord is a trademark of Discord Inc. MIT licence, see <a href="LICENSE">LICENSE</a>.</sub>
