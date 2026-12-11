# herdr-qol

Quality-of-life mods for [Herdr Desktop](https://herdr.dev) (`herdr-app`).

Each top-level folder is a standalone Herdr mod containing its own `mods/<name>/` implementation, optional `keys.json` bindings, `RECIPE.md`, and `preview.png`.

---

## Mods

### [`guake-terminal`](./guake-terminal)

A persistent **Guake / Yakuake**-style floating dropdown terminal toggled with `F12` over any active workspace or agent tab (Claude Code, Codex, etc.) without splitting your layout.

* **Instant `F12` toggle** with immediate typing via the control bar and persistent `herdr-core` sessions in the background.
* **5 live-switchable positions:** `Top`, `Bottom`, `Left`, `Right`, and `Center`, plus size steps (`−` / `+` / `⤢`).
* **Per-Space isolation (default):** keeps separate terminal sessions and directories per Herdr Space (including remote SSH spaces), with an optional `Global` scope toggle.
* **Multi-tab dropdown** (`+`, switch, close) and inline settings (`⚙`) for flush vs floating edge margins, bar placement, and `CWD` behavior.

![Guake Terminal](guake-terminal/preview.png)

→ Full instructions & optional shortcuts: [`guake-terminal/README.md`](./guake-terminal/README.md) · [`guake-terminal/RECIPE.md`](./guake-terminal/RECIPE.md)

---

### [`workspace-branch`](./workspace-branch)

A compact bottom-toolbar pill showing the active space/pane's **Git branch**, **worktree badge (`WT`)**, and **quick Git status** (`•dirty`, `↑ahead`, `↓behind`), with a click popup to view and switch Git worktrees.

* **Live branch & quick status:** hides automatically outside Git repositories and pauses polling while the window is hidden.
* **Worktree awareness:** detects linked Git worktrees (`--git-dir` vs `--git-common-dir`) and displays a `WT` badge.
* **1-click worktree switcher:** lists `git worktree list` checkouts to switch or open a Space, or open Herdr's native **New worktree** / **Remove...** dialogs.
* **Remote SSH compatible:** runs `git` via `exec(..., { cwd, on: machine })`.

![Workspace Branch](workspace-branch/preview_2.png)

→ Full instructions: [`workspace-branch/README.md`](./workspace-branch/README.md) · [`workspace-branch/RECIPE.md`](./workspace-branch/RECIPE.md)

---

## Quick Install

Clone the repo and copy any mod's `mods/<name>` folder into `~/.config/herdr-app/mods/`:

```bash
git clone https://github.com/urkh/herdr-qol.git
cp -r herdr-qol/guake-terminal/mods/guake-terminal ~/.config/herdr-app/mods/
cp -r herdr-qol/workspace-branch/mods/workspace-branch ~/.config/herdr-app/mods/
```

Verify each installed mod:

```bash
herdr-app check ~/.config/herdr-app/mods/guake-terminal
herdr-app check ~/.config/herdr-app/mods/workspace-branch
```

See each mod's own `README.md` for `keys.json` shortcuts (`guake-terminal`) or layout placement (`workspace-branch`).

---

## Repository Structure

```text
herdr-qol/
├── .github/
│   └── workflows/
├── README.md
├── guake-terminal/
│   ├── README.md
│   ├── RECIPE.md
│   ├── keys.json
│   ├── preview.png
│   └── mods/
│       └── guake-terminal/
└── workspace-branch/
    ├── README.md
    ├── RECIPE.md
    ├── preview.png
    ├── preview_2.png
    └── mods/
        └── workspace-branch/
```
