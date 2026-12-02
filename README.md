# Schatetsu — Polyglot Mecha Arena

**Schatetsu** adalah game RPG pertarungan berbasis kuis pembelajaran bahasa (**9 bahasa target** & **5 bahasa antarmuka**) yang menggabungkan duel taktis Chibi Mecha, sistem pengulangan berjarak (*SM-2 Spaced Repetition*), dan simulasi standar ujian internasional.

## Fitur Utama
* **9 Bahasa Target Ujian Internasional**:
  * 日本語 (**JLPT N5–N1 • JFT-Basic**)
  * 한국어 (**TOPIK I & II Lv.1–6**)
  * 中文 (**HSK 1–6**)
  * English (**CEFR A1–C2 • TOEIC**)
  * Bahasa Indonesia (**BIPA 1–6 • UKBI**)
  * Deutsch (**Goethe-Zertifikat A1–C2**)
  * Nederlands (**CNaVT • NT2 A1–C2**)
  * العربية (**APT • CEFR A1–C2**)
  * Français (**DELF / DALF A1–C2**)
* **60-Level Campaign (6 Arc)**: Progresi dari dasar hingga *Grandmaster Trial* (`data/campaign_levels.json`) yang terisolasi per akun & per bahasa target.
* **Pertarungan Taktis & Partner Assist**:
  * Efektivitas elemen (`1.25x` / `0.85x`) & status efek aktif (`burn`, `freeze`, `shock`, `regen`, `atk_up`).
  * **Fever & Overdrive Surge**: Mengisi hingga 100% memberi `+35% DMG` & potongan biaya KI 50% selama 2 giliran.
  * **Event Arena Dinamis**, **Timed Perfect Parry `[D]`**, dan **Active Partner Assist `[P]`** (`Shiba`, `Kitsune`, `Tanuki`, `Maneki`).
* **Mode Tambahan**: Roleplay SSW/Profesional multi-bahasa, Sentence Builder, Speed Match, Dojo Flashcards & Radical Builder, Audio Dictation & Pronunciation Shadowing, serta Mecha-Zukan 89 karakter.
* **Privasi & Keamanan**: Akun privat terisolasi per pemain (*no guest leakage*), PBKDF-hash password/PIN, rate-limiting login, pembatasan CORS/WebSocket origin, dan fitur Ganti PIN di menu Options.

---

## Cara Bermain (User Play)

### 1. Portable Single-File `.exe` (Windows — Paling Praktis)
Jalankan **1 file tunggal** tanpa perlu install Python, Go, atau Node.js:
```powershell
.\release\Schatetsu_Portable.exe
```
`Schatetsu_Portable.exe` sudah membundel seluruh aset `web/` + `data/` di dalamnya, otomatis membuka browser ke `http://localhost:3001`, dan menyimpan progres akun privat secara lokal ke folder `db/` di sebelahnya.

### 2. Launcher Desktop & Web (Dari Source/Folder Proyek)
* **Klik 2x** `Start_Schatetsu.bat`, atau jalankan:
  ```powershell
  python schatetsu.py
  ```
* Atau jalankan server standar langsung:
  ```powershell
  .\schatetsu.exe -addr :3001
  ```
  Lalu buka `http://localhost:3001`.

---

## Build & Pengujian (Developer)

### Build Portable EXE (`release/Schatetsu_Portable.exe`)
```powershell
powershell -ExecutionPolicy Bypass -File scripts/build_portable.ps1
```

### Menjalankan Seluruh Test
```powershell
# TypeScript, Bundle & Node Tests
cd client-ts
npm ci
npx tsc --noEmit --noUnusedLocals --noUnusedParameters
npm run build
npm test
node --test tests/ui_layout.test.mjs

# Go Backend Tests
cd ../server
go vet ./...
go test -count=1 -v ./...

# Python, Node Artifact Audit & .NET Validator
cd ..
python python/curriculum_analytics.py
node node/polyglot_orchestrator.mjs
dotnet run --project dotnet-validator/SchatetsuValidator.csproj
```

---

## Struktur Proyek
* `client-ts/` — Engine game TypeScript (`main.ts`, `quiz.ts`, `fighters.ts`, `features.ts`, `i18n.ts`, `multilang_bank.ts`, `engines/`) & unit test
* `server/` — Server HTTP, auth/vault terisolasi, WebSocket hub (`main.go`, `ws_hub.go`, `embed_*.go`)
* `data/` — Dataset kurikulum JSON (`campaign_levels.json`, `jlpt_levels.json`, `characters.json`, `lang_*.json`, dll.)
* `web/` — HTML, CSS (`schatetsu.css`), Service Worker, logo/ikon (`assets/schatetsu.ico`), & bundle JS/WASM (`dist/`)
* `db/` — Skema SQLite (`schatetsu_schema.sql`) & penyimpanan vault privat runtime
* `scripts/` — Script build portable (`build_portable.ps1`)
* `python/`, `node/`, `wasm-engine/`, `dotnet-validator/` — Tooling analitik, orkestrator, compiler WASM, & validator .NET 8

## Lisensi
[MIT License](LICENSE)
