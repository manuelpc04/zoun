<p align="center">
  <img src="src-tauri/icons/128x128.png" alt="Zoun logo" width="96" height="96" />
</p>

<h1 align="center">Zoun</h1>

<p align="center">
  A PS4-inspired quick overlay menu for Windows.<br />
  Control music, per-app volume, and live Discord voice calls with keyboard, mouse, or controller without Alt-Tabbing out of your game.
</p>

<p align="center">
  <strong>English</strong> · <a href="README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://github.com/manuelpc04/zoun/releases"><img src="https://img.shields.io/github/v/release/manuelpc04/zoun?style=flat-square" alt="Latest Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11-0078D6?style=flat-square" alt="Windows 10/11" />
</p>

---

<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/zoun-dark-red.png" alt="Zoun dark theme with dynamic crimson accent over Rocket League" />
      <br /><sub>Dark theme · Dynamic crimson accent</sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/zoun-dark-cyan.png" alt="Zoun dark theme with dynamic cyan accent over Rocket League" />
      <br /><sub>Dark theme · Dynamic cyan accent</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/zoun-light-gold.png" alt="Zoun light theme with dynamic warm gold accent over Rocket League" />
      <br /><sub>Light theme · Dynamic warm gold accent</sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/zoun-light-blue.png" alt="Zoun light theme with dynamic sky blue and orange accent over Rocket League" />
      <br /><sub>Light theme · Dynamic sky &amp; orange accent</sub>
    </td>
  </tr>
</table>

## Why Zoun?

I built Zoun because I missed having a console-style quick menu on Windows. Whenever I wanted to lower a friend's volume in Discord, mute an app, or skip a track on Spotify mid-game, I had to Alt-Tab or open three different windows. Zoun puts all of that in a single side dock you can pull up with a shortcut or with your controller (PS, Xbox, Home, or any custom button/combo).

It runs as a regular transparent always-on-top window (Tauri 2 + Rust + React) with no DLL injection, no game hooks, and no telemetry, so it stays completely safe alongside anti-cheat software.

## What It Does

- **Now Playing (Windows SMTC)**: Displays track info, album art, progress, play/pause, previous/next, and the active player's volume. You can choose between **Auto** (Windows decides), **Selected** (lock to one app like Spotify), or a custom **Priority list**.
- **System & Per-App Audio (WASAPI / Core Audio)**: Master volume slider + mute button, plus individual volume sliders, mute toggles, and real app icons for running audio sessions.
- **Discord Voice Control (Local RPC/IPC)**: Connects directly to your desktop Discord client with no external servers or bots. Shows live voice ping (`ms`), speaking indicators, mute/deafen/hang up, single-line 0–200% volume and local mute per person, quick channels with member previews (up to 5 pinned or 3 recent), inline channel switching while in a call, and an integrated **All** active rooms view right inside the **Chat** card listing only voice channels that currently have people in them across your chosen servers.
- **Universal Controller Support (XInput + Raw Input HID)**: Works natively in the background with **Xbox**, **PlayStation** (DualShock 4, DualSense, DualSense Edge over USB or Bluetooth), **Nintendo Switch Pro**, and **generic HID** controllers. Open/close Zoun with the **PS / Xbox / Home** button or record any custom button or 2–3 button combo (instant tap `0 s` or hold up to `3 s`), with button labels automatically adapted to your controller. Focus starts on Play/Pause, remembers where you left it, and works inside Settings too (`B`/`○` or `Esc` to go back). While the menu is open, you can bind quick actions to media, Discord, and master mute.
- **Custom Looks, Languages & Layouts**: Live System/Dark/Light themes, **English / Spanish** UI selector, dual-color dynamic theming extracted from the current track's album art (accent + tinted dock surface with WCAG contrast, plus 5 solid accents), 3 icon styles, 4 bundled fonts (**Sora**, **Exo 2**, **Michroma + Inter**, **Geist + Geist Mono**) with live preview, widget reordering, profiles, and an optional Start with Windows toggle in Settings.

## Requirements

- Windows 10 or Windows 11 (64-bit)
- Microsoft Edge WebView2 Runtime (already included on Windows 11 and most Windows 10 installs)

## Installation

1. Grab the latest installer (`.exe` / `.msi`) or portable binary from [GitHub Releases](https://github.com/manuelpc04/zoun/releases).
2. Run it. Zoun starts silently in the system tray (no taskbar entry).
3. Open it with `Ctrl+Shift+Space`, `F8`, by clicking the tray icon, or with your controller's **PS / Xbox / Home** button (or any custom button/combo you set in Settings).
4. *(Optional)* Turn on **Inicio con Windows** in Settings if you want it to launch at sign-in.

> **About Windows SmartScreen:** Since this is an independent open-source release without a paid code-signing certificate, Windows SmartScreen may show an *"Unknown publisher"* prompt on first run. Click **More info → Run anyway**, or inspect the code and [build it yourself](#building-from-source).

## Controls & Shortcuts

| Action | Default | Configurable |
| --- | --- | --- |
| Open / close Zoun (keyboard) | `Ctrl+Shift+Space` or `F8` | Yes (Settings → Global shortcuts) |
| Open / close Zoun (controller) | Hold **PS / Xbox / Home** button (1 s) | Yes (record any button or 2–3 button combo, `0 s` instant to `3 s` hold, presets, XInput vibration toggle) |
| Navigate menu (controller) | D-pad / Left stick, `A`/`✕` select, `B`/`○` back/close | Fixed |
| Quick binds (while menu is open) | `Y`/`△` Play/Pause, `LB`/`L1` & `RB`/`R1` Prev/Next, `X`/`□` Discord Mute, `LT`/`L2` Deafen, `RT`/`R2` Master Mute | Yes (Settings → Gamepad, labels adapt to controller) |

> **Controller tip:** To avoid Xbox Game Bar or Steam stealing the Guide / PS / Home button, turn off *"Open Game Bar using this button"* in **Windows Settings → Gaming → Game Bar** and disable Guide button focus in **Steam → Settings → Controller** — or record a custom combo (like `L1 + R1` or `Share + Options`) in **Settings → Gamepad**.

## Discord Setup

Because Zoun talks directly to your local Discord client without any hosted backend, you create your own free app in the Discord Developer Portal once (takes about 2 minutes). Credentials are encrypted locally with Windows DPAPI.

See the step-by-step guide in [docs/DISCORD_SETUP.md](docs/DISCORD_SETUP.md) (there is also a built-in guide with copy/open buttons inside **Settings → Discord**).

## Known Limitations

- Does not draw over **exclusive fullscreen** games (use borderless windowed mode).
- Does not block controller input from also reaching the game in the background.
- Settings import/export is not implemented yet.

## Building from Source

You need **Node.js 20+**, **Rust (stable)**, and **MSVC Build Tools / Windows SDK**.

```powershell
git clone https://github.com/manuelpc04/zoun.git
cd zoun
npm install
npm run tauri dev
```

Run checks or build the release installer:

```powershell
npm run typecheck
npm run test
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri build
```

## Contributing & Security

- Pull requests and bug reports are welcome. Check [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.
- For security issues, see [SECURITY.md](SECURITY.md) to report privately.

## License

[MIT](LICENSE) © 2026 Manuel Pérez.
