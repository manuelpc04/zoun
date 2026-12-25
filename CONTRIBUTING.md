# Contributing to Zoun

Thank you for your interest in contributing to **Zoun**!

## Development Environment

- **OS**: Windows 10 or Windows 11 (64-bit)
- **Node.js**: 20+ (with `npm`)
- **Rust**: stable toolchain (`rustup`, `cargo`, `clippy`) + MSVC Build Tools & Windows SDK
- **WebView2 Runtime**

## Getting Started

```powershell
git clone https://github.com/manuelpc04/zoun.git
cd zoun
npm install
npm run tauri dev
```

> **Note:** Because Zoun uses single-instance protection, close any installed copy of Zoun from the system tray before running `npm run tauri dev`. Also, the **Inicio con Windows** toggle is intentionally blocked in development builds (`cfg(dev)` / `target/debug`) so dev executables are never registered in Windows Startup.

## Verification Checklist

Before opening a Pull Request, please make sure all checks pass:

```powershell
npm run typecheck
npm run test
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings -A clippy::collapsible_if -A clippy::chunks_exact_to_as_chunks
```

## Code Conventions

- **TypeScript**: strict mode (`noUnusedLocals`, `noUnusedParameters`); functional components and hooks.
- **Styling**: Tailwind CSS + semantic CSS variables (`--zoun-*`) in `src/styles.css`. Avoid hardcoded hex colors in components.
- **Tauri boundary**: keep all `invoke` / `listen` calls inside `src/lib/tauri.ts`. Keep capabilities minimal (`src-tauri/capabilities/default.json`).
- **No invasive hooks**: do not introduce DLL injection, game hooks, or exclusive fullscreen overlays that could trigger anti-cheat systems.
- **Secrets**: never commit credentials, OAuth secrets, or personal data. Use Windows DPAPI (`src-tauri/src/discord_auth.rs`) for local secret storage.

## Pull Requests

1. Fork the repository and create a feature branch from `main`.
2. Keep changes focused and include unit tests (`*.test.ts` / `*.test.tsx` or Rust `#[cfg(test)]`).
3. Fill out the PR template and link any related issues.
