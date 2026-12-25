# Discord Local RPC Setup Guide

**English** · [Español](DISCORD_SETUP.es.md)

Zoun controls live Discord voice calls directly through your desktop Discord client using **Local RPC/IPC** (`\\.\pipe\discord-ipc-0`). Because Zoun has no central backend server, each user creates their own free Discord application once. Your credentials stay strictly on your PC, encrypted with **Windows DPAPI**.

---

## Step 1: Create a Discord Application

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and sign in.
2. Click **New Application** (top right), name it `Zoun` (or any name you like), accept the terms, and click **Create**.

## Step 2: Configure the OAuth2 Redirect

1. In the left sidebar, open **OAuth2**.
2. Under **Redirects**, click **Add Redirect** and enter:
   ```text
   http://localhost
   ```
3. Click **Save Changes** at the bottom.

## Step 3: Copy Client ID and Client Secret

1. Still in **OAuth2 → Client information**:
   - Copy the **Client ID**.
   - Click **Reset Secret** (if not visible) and copy the **Client Secret**.

> Keep your Client Secret private. Never share it or commit it publicly.

## Step 4: Link Zoun to Discord

1. Make sure the **Discord desktop app** is open.
2. Open **Zoun → Settings → Discord**.
3. Paste your **Client ID** and **Client Secret**, then click **Guardar** (Save).
4. Click **Conectar con Discord** (Connect with Discord).
5. A permission prompt will appear inside your Discord desktop app. Click **Authorize**.

Zoun is now linked! Whenever you join a voice channel, participants, live voice ping (`ms`), speaking indicators, mute/deafen, hang up, and per-user volume controls (0–200%) will appear automatically.

## Step 5 (Optional): Watched Communities & Quick Channels

1. Still in **Settings → Discord**, click **Seleccionar comunidades** (Select communities) and pick up to **8 servers** you want Zoun to monitor.
2. Expand any server to **pin up to 5 favorite voice channels** (if none are pinned, Zoun automatically shows your 3 most recent voice channels).
3. Back in the main dock, click **All** (`Todos`) on the **Chat** card to switch the card into the active voice rooms view across your watched servers (with a **Back** button to return), or use **Switch** while already in a call to jump straight to another channel.

---

## Security & Storage

- Credentials and OAuth2 tokens are encrypted with **Windows DPAPI** (`CryptProtectData`, tied to your Windows user account) and stored in `%LOCALAPPDATA%\Zoun\discord.dat`.
- Zoun only communicates with your local Discord client and `https://discord.com/api/oauth2/token` to exchange/refresh your OAuth2 token.
- You can disconnect and wipe stored tokens anytime from **Settings → Discord → Desconectar**.

## Troubleshooting

- **"Discord cerrado" (Discord closed)**: Make sure the desktop Discord client is running (the browser version does not expose Local RPC).
- **OAuth2 error / invalid redirect**: Double-check that `http://localhost` (no trailing slash, `http`, not `https`) is saved under **OAuth2 → Redirects**.
- **No prompt appears in Discord**: Check if Discord is minimized in the system tray and bring it to the foreground while clicking **Conectar con Discord**.
