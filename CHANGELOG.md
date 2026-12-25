# Changelog

All notable changes to **Zoun** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0]

### Added
- Console-inspired floating overlay dock for Windows 10/11 (Tauri 2 + React + Rust) living in the system tray with single-instance protection.
- **Now Playing** widget backed by Windows SMTC with real album art, track progress, play/pause, previous/next, player volume slider, and configurable source mode (Auto, Selected app, or Priority list).
- **Audio** widget backed by Windows Core Audio (WASAPI) with master volume, master mute toggle, per-app volume/mute controls, and native app icons.
- **Discord** (`Chat`) widget backed by Discord Local RPC/IPC with guided setup, DPAPI-encrypted OAuth2 credentials, live voice ping badge, speaking indicators, mute/deafen, hang up, single-line per-member volume (0–200%) & mute, quick voice channels with member previews (up to 5 pinned or 3 recent) + 1-click join/switch, and an integrated **All / Todos** active rooms view inside the card with a Back button.
- **Universal controller support (XInput + Win32 Raw Input/HID)** from Rust: native background support for Xbox, PlayStation (DualShock 4, DualSense, DualSense Edge over USB and Bluetooth), Nintendo Switch Pro, and generic HID controllers. Open/close Zoun with the PS/Xbox/Home button or record any custom button or 2–3 button combo (instant `0 s` tap or hold up to `3 s`), with live hot-plug detection, controller-adapted button labels, default focus on Play/Pause with focus memory, D-pad/stick navigation across both the dock and Settings, and 7 user-bindable quick actions while the menu is open (`Now Playing`, `Discord`, and `Master Audio`).
- **Configurable global keyboard shortcuts** (defaults: `Ctrl+Shift+Space` and `F8`).
- **Appearance, Languages & Profiles**: live System/Dark/Light themes, **English / Spanish** UI and tray menu, 5 solid accent colors + dual-color dynamic theming extracted from album artwork with WCAG contrast, 3 icon styles with visual samples, 4 bundled fonts (`Sora`, `Exo 2`, `Michroma + Inter`, `Geist + Geist Mono`) with live preview, one-click Appearance reset, customizable widget grid editor, and multiple profiles.
- **Start with Windows** toggle in Settings via per-user Registry (`HKCU\...\Run\Zoun`), requiring no admin privileges and safeguarded against registering development/debug binaries.
- Strict Content Security Policy (CSP) and MIT license.
