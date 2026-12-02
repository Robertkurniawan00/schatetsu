<div align="center">
  <img src="web/assets/icon.svg" alt="Schatetsu Logo" width="128" height="128" />
  <h1>Schatetsu — Polyglot Mecha Arena</h1>
  <p>
    <strong>An international exam-standard language learning tactical RPG across 9 target languages and 5 UI languages</strong><br />
    Powered by Chibi Mecha turn-based duels, SM-2 Spaced Repetition, and a standalone native Windows desktop runtime.
  </p>
  <p>
    <a href="https://github.com/Robertkurniawan00/schatetsu/actions/workflows/ci.yml">
      <img src="https://github.com/Robertkurniawan00/schatetsu/actions/workflows/ci.yml/badge.svg" alt="Schatetsu CI" />
    </a>
    <a href="https://github.com/Robertkurniawan00/schatetsu/releases/latest">
      <img src="https://img.shields.io/github/v/release/Robertkurniawan00/schatetsu?color=FF5C77&label=Portable%20EXE" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/Languages-9%20Exam%20Standards-38D9A9" alt="9 Exam Standards" />
    <img src="https://img.shields.io/badge/Windows-Standalone%20WebView2-2A2438" alt="Standalone Desktop EXE" />
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-FFD166" alt="MIT License" />
    </a>
  </p>
</div>

---

## Overview

**Schatetsu** blends structured international language exam preparation with arcade Chibi Mecha arena combat. Instead of passive flashcards, players clear battles, timed parries, multi-step professional roleplay dialogues, listening/shadowing drills, and **60-level Campaigns** while long-term retention is tracked per isolated player vault using **SM-2 Spaced Repetition**.

### Supported Curriculum Standards (9 Target Languages)

| Language | Code | Official Exam Alignment | Modules & Packs |
| :--- | :---: | :--- | :--- |
| **Japanese** (日本語) | `ja` | JLPT N5–N1 • JFT-Basic | Kana, 661 Vocab, 159 Kanji, 76 Grammar, 3-Level Textbooks, JLPT N5–N1 Arena, Multi-step SSW Roleplay |
| **Korean** (한국어) | `ko` | TOPIK I & II (Lv.1–6) | 83 Exam Items (Core + `lang_ko.json`), Levels 1–5, 2 Multi-step Roleplay Scenarios |
| **Chinese** (中文) | `zh` | HSK 1–6 | 80 Exam Items (Core + `lang_zh.json`), Levels 1–5, 2 Multi-step Roleplay Scenarios |
| **English** | `en` | CEFR A1–C2 • TOEIC | 82 Exam Items (Core + `lang_en.json`), Levels 1–5, 2 Multi-step Roleplay Scenarios |
| **Indonesian** (Bahasa Indonesia) | `id` | BIPA 1–6 • UKBI • EYD V | 81 Exam Items (Core + `lang_id.json`), Levels 1–5, 2 Multi-step Roleplay Scenarios |
| **German** (Deutsch) | `de` | Goethe-Zertifikat A1–C2 | 81 Exam Items (Core + `lang_de.json`), Levels 1–5, 2 Multi-step Roleplay Scenarios |
| **Dutch** (Nederlands) | `nl` | CNaVT • NT2 A1–C2 | 81 Exam Items (Core + `lang_nl.json`), Levels 1–5, 2 Multi-step Roleplay Scenarios |
| **Arabic** (العربية) | `ar` | APT • CEFR A1–C2 | 81 Exam Items (Core + `lang_ar.json`), Levels 1–5, 2 Multi-step Roleplay Scenarios |
| **French** (Français) | `fr` | DELF / DALF A1–C2 | 80 Exam Items (Core + `lang_fr.json`), Levels 1–5, 2 Multi-step Roleplay Scenarios |

Full UI localization is included in **5 interface languages**: Indonesian (`id`), English (`en`), Dutch (`nl`), Chinese (`zh`), and German (`de`).

---

## Key Features

- **60-Level Campaign (6 Story Arcs)**: Progressive stages from foundational drills to the *Grandmaster Trial* (`data/campaign_levels.json`), persisted independently per player account and target language.
- **Tactical Mecha Combat**:
  - **Elemental Affinity** (`1.25x` advantage / `0.85x` resistance) and persistent status effects (`burn`, `freeze`, `shock`, `regen`, `atk_up`).
  - **Fever & Overdrive Surge**: Reach 100% Fever for `+35% DMG` and 50% reduced skill energy cost for 2 turns.
  - **Dynamic Arena Events**, **Timed Perfect Parry (`[D]`)**, and **Partner Assist (`[P]`)** (`Shiba`, `Kitsune`, `Tanuki`, `Maneki`).
- **Focused Training Modes**:
  - **Multi-Step Roleplay**: Situational dialogue trees testing register/keigo choices across all 9 languages.
  - **Dojo Tools**: Kana & Kanji Radical Builder, Sentence Builder, Speed Match, Flashcards, Audio Dictation & Pronunciation Shadowing, plus an 89-fighter **Mecha-Zukan**.
- **Standalone Native Desktop App**: Launches directly in a native Win32 **WebView2** window (`-H windowsgui`) with no console window and no external browser tabs.
- **Private Local Vault & Security**: Strict per-account save isolation (*no guest leakage*), PBKDF-hashed PIN/password authentication, login rate-limiting, origin-locked CORS/WebSocket checks, and in-game PIN rotation under **Options**.

---

## Quick Start (Playing on Windows)

### 1. Standalone Portable Executable *(Recommended)*
Download `Schatetsu_Portable.exe` from the [Latest GitHub Release](https://github.com/Robertkurniawan00/schatetsu/releases/latest) and double-click to launch:

```powershell
.\release\Schatetsu_Portable.exe
```

- Requires **no** Go, Node.js, Python, or .NET installation.
- Embeds the entire `web/` bundle, shaders, WASM modules, and `data/` curriculum packs inside a single portable binary.
- Stores isolated player vaults locally in a sibling `db/` folder.

### 2. Running From Source / Workspace
Double-click `Start_Schatetsu.bat`, or run directly from PowerShell / Command Prompt:

```powershell
# Launch native desktop app using workspace assets
.\schatetsu.exe -addr :3001

# Or via the Python desktop launcher
python schatetsu.py
```

---

## Developer Build & Verification

### Prerequisites
- **Node.js** `22+` (TypeScript, esbuild, WASM build scripts, layout/engine tests)
- **Go** `1.22+` (Backend HTTP/WebSocket server & Windows WebView2 binary)
- **Python** `3.12+` with `pillow` (`pip install pillow` for `.ico` + `.syso` COFF icon embedding)
- **.NET SDK** `8.0+` (C# curriculum integrity validator)

### Build Standalone & Portable Windows EXEs
```powershell
powershell -ExecutionPolicy Bypass -File scripts/build_portable.ps1
```
This script compiles the TypeScript bundle (`web/dist/schatetsu.bundle.js`), builds `web/assets/schatetsu.ico` and `server/rsrc_windows_amd64.syso`, builds `schatetsu.exe`, and packages `release/Schatetsu_Portable.exe`.

### Run the Full Polyglot Test Suite
```powershell
# 1. TypeScript type-check, build & Node tests
cd client-ts
npm ci
npx tsc --noEmit --noUnusedLocals --noUnusedParameters
npm run build
npm test
node --test tests/ui_layout.test.mjs

# 2. Go vet & backend unit tests
cd ../server
go vet ./...
go test -count=1 -v ./...

# 3. Python analytics, Node artifact audit & .NET 8 curriculum validator
cd ..
python -m py_compile schatetsu.py python/curriculum_analytics.py
python python/curriculum_analytics.py
node node/polyglot_orchestrator.mjs
dotnet run --project dotnet-validator/SchatetsuValidator.csproj
```

---

## Project Architecture

```text
schatetsu/
├── client-ts/           # TypeScript game engine, quiz/SRS logic, i18n, multilang banks & tests
├── server/              # Go HTTP vault server, WebSocket hub, Win32 WebView2 host & portable embedder
├── data/                # JSON curriculum datasets (JLPT N5-N1, 60-level campaign, lang_*.json packs)
├── web/                 # Entry HTML, stylesheets, Service Worker, icon SVG/ICO & compiled JS/WASM dist
├── wasm-engine/         # Zero-dependency WebAssembly builders (combat, physics & tactical SRS/AI)
├── db/                  # SQLite schema (schatetsu_schema.sql) & local runtime vault storage (gitignored)
├── python/              # Icon/COFF resource generator & SQLite/curriculum analytics script
├── node/                # Polyglot artifact integrity auditor (27 runtime artifacts)
├── dotnet-validator/    # C# .NET 8 strict schema & cross-reference validator
├── scripts/             # Portable Windows release packager (build_portable.ps1)
└── .github/workflows/   # Automated Ubuntu test suite + Windows Portable EXE release workflow
```

---

## License

Licensed under the [MIT License](LICENSE).
