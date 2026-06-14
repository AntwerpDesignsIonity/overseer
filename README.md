# ⚡ OVERSEER — cross-platform runner (React + Tauri)

The desktop edition of the Ionity repo guardian. Same engine as `overseer.ps1`
— scan local git repos, compare to GitHub, fast-forward sync, discover & clone
missing repos — wrapped in a branded React UI with the animated intro
(8-bit tree grows → an Ionity star arcs over it → the **IONITY** logo reveals).

Native, tiny binaries for **Windows · macOS · Linux** via Tauri (Rust shell).

## Architecture

```
overseer-app/
├─ src/                      React + TypeScript UI
│  ├─ components/Intro.tsx   canvas intro: tree → star arc → IONITY
│  ├─ components/RepoGrid.tsx live repo grid + sync / discover / clone
│  ├─ lib/api.ts             typed bridge to the Rust commands
│  └─ lib/types.ts           shared shapes + status legend
├─ src-tauri/
│  ├─ src/lib.rs             git/gh engine (scan, status, ff-sync, discover, clone)
│  ├─ tauri.conf.json        window + bundle config
│  └─ capabilities/          ACL (core + dialog)
└─ public/                   brand assets (logo, eagle)
```

The Rust side shells out to your installed `git` and `gh` (GitHub CLI) — exactly
like the PowerShell version, so behaviour and auth are identical.

## Prerequisites

- **Node 18+** and **Rust 1.77+** (`cargo`)
- **git** on PATH
- **gh** (GitHub CLI), authenticated — only for Discover / Clone
- Tauri OS deps: on Linux, WebKitGTK & friends — see https://tauri.app/start/prerequisites/

## Run it (dev)

```bash
cd overseer-app
npm install
npm run tauri dev
```

## Build a native installer

```bash
npm run tauri build
```

Output lands in `src-tauri/target/release/bundle/` (`.msi`/`.exe` on Windows,
`.dmg`/`.app` on macOS, `.deb`/`.AppImage` on Linux).

## Status legend

| Symbol | Meaning |
|:------:|---------|
| `✓` | up to date |
| `⇣` | behind → fast-forwarded (or can be) |
| `↑` | ahead → unpushed commits |
| `✱` | uncommitted changes → skipped |
| `⤳` | diverged → manual merge |
| `∅` | no upstream tracking branch |
| `⚑` | detached HEAD |
| `✗` | fetch / fast-forward failed |

Defaults (root folder, org, depth) persist in `localStorage`. Click the logo in
the top bar to replay the intro.
