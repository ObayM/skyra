<h1 align="center">
  <img src="packaging/icon.svg" alt="Skyra logo" width="110" />
  <br />
  Skyra
</h1>
<h3 align="center">Go above the sky limit</h3>
<div align="center">
  <a href="https://github.com/ObayM/skyra/releases/latest"><img alt="GitHub Release" src="https://img.shields.io/github/v/release/ObayM/skyra?logo=github&label=Latest%20Release"></a>
  <a href="https://github.com/ObayM/skyra/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/ObayM/skyra?style=flat&logo=github&label=Stars&color=yellow"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/ObayM/skyra?label=License"></a>
</div>

<br />

<img src="brand/readme/hero.png" alt="A physics lesson in Skyra" />

Skyra is a desktop app for learning anything, you can point it at a folder of PDF textbooks and your AI agent teaches you from them and you can also open it empty and ask about any concept :)

## Features

- Skyra works by asking you to guess before it explains, then gives you exercises
- Shows live scenes right in the chat (a graph, a molecule, a reaction) that you can drag, slide, and flip.
- Includes a handwriting pad: You can draw/write equations and interact with Skyra through the pad
- Runs on your subscriptions: It uses Claude Code, Codex, or Gemini through the Antigravity CLI. You can also bring an OpenAI-compatible API key (OpenRouter, Vercel AI Gateway, a custom URL) or a local model (Ollama, LM Studio).
- Supports multilingual learning, especially for Arabic learners, as it can read Arabic books and can reply in Arabic, with right-to-left text and equations laid out properly (the interface is English for now).
- Fully native (Qt Quick and C++), so it's faster and the pen feels right :)

## Install

Download from the [latest GitHub release](https://github.com/ObayM/skyra/releases/latest). You also need one of the agents above signed in (Skyra finds it on first run), or an API key or local model.

- **Linux**: `Skyra-x86_64.AppImage` (make it executable and run).
- **Windows**: `Skyra-Setup-x64.exe`, a per-user installer. It isn't signed yet, so SmartScreen warns: click More info, then Run anyway.
- **macOS (Apple Silicon)**: `Skyra-mac.dmg`. It isn't signed yet: right-click the app and choose Open, or allow it in System Settings, Privacy & Security.

## How it works

Skyra is a native Qt Quick app with thin C++. A small TypeScript helper on Bun runs the agent (Claude Agent SDK, Codex, Antigravity, or the API), serves the agent's tools over MCP (show a scene, ask an exercise, read book pages), and compiles scenes. Scenes are written in [Limn](https://github.com/ObayM/limn) and drawn natively.

## Privacy

Your books, chats, and pad stay on your computer. The agent reads only the pages it needs and sends them to your AI provider as part of the lesson, under your own account. Nothing reaches Skyra's server unless you sign in to sync. If you do, synced data travels over HTTPS and sits on an encrypted disk, though it isn't end-to-end encrypted yet.

## Development

You need Qt 6.11 (with the Qt PDF module), CMake, Ninja, and Bun. Clone [Limn](https://github.com/ObayM/limn) next to Skyra so it sits at `../limn`.

```text
app/        the Qt Quick app
helper/     the Bun helper that runs agents and tools
server/     accounts and sync, Bun and SQLite
packaging/  AppImage, Windows installer, dmg
bench/      lesson benchmarks across models
checks/     small tests run before building
i18n/       translations
```

```sh
cd limn && bun install && node tools/build.mjs && cd ..
cd skyra/helper && bun install --omit optional && bun build vendor.ts --target=bun --format=esm --outfile=vendor/agent.js && cd ..
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release && cmake --build build
./build/app/skyra
```

## License

[AGPL-3.0](LICENSE)
