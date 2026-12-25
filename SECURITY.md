# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `0.1.x` | Yes |

## Security Model

Zoun is designed as a local-only desktop utility:

- **Minimal WebView permissions**: only `core:default` is enabled in Tauri capabilities, paired with a strict Content Security Policy (CSP) blocking external scripts and network requests from the WebView.
- **Local credential encryption**: Discord OAuth2 credentials (`client_id`, `client_secret`, access/refresh tokens) are encrypted with **Windows DPAPI** (`CryptProtectData`, scoped to the current Windows user) and stored in `%LOCALAPPDATA%\Zoun\discord.dat`. Secrets are never exposed to the frontend.
- **No telemetry or external backend**: the only outbound network request is the OAuth2 token exchange/refresh over HTTPS (`WinHTTP`) directly to `https://discord.com/api/oauth2/token` when the user configures Discord integration.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public GitHub issue.

Instead, report it privately using **GitHub Security Advisories** at:
https://github.com/manuelpc04/zoun/security/advisories/new

Please include:
- A clear description of the vulnerability and potential impact.
- Steps to reproduce or a proof of concept.
- Your Windows version and Zoun version.

We will acknowledge your report as soon as possible and work with you on a fix before public disclosure.
