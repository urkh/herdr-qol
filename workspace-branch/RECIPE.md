# Workspace Branch

A compact inline Git branch, worktree indicator, and quick status pill for the Herdr bottom toolbar, with a click popup to inspect and switch Git worktrees.

![Workspace Branch](preview.png)

## What you see

- **Toolbar pill (inline):** hidden (`size_0()`) outside Git repositories. Inside a Git repo, shows an optional `WT` badge (`t.accent` on `t.surface`) for linked worktrees, `⎇ <branch>` (`11 px`, `t.foreground`), and status counts when non-zero: `•<dirty>` (`t.working`), `↑<ahead>` (`t.accent`), `↓<behind>` (`t.blocked`).
- **Worktree popup (`320 × 280 px` at pointer):** header (`Git Worktrees`, `×`), scrollable worktree list showing `MAIN` / `WT` badge, branch/HEAD, shortened path, and `Current` / `Switch` / `Open` action, plus footer buttons `+ New worktree` and `Remove...` when `spaceId` is present.

## How it behaves

- Reads `focused()`, `panes()`, and `spaces()` to resolve the active `(machine, cwd)` and shows `pane.branch || space.branch` immediately while `exec("git", ["status", "--porcelain=v2", "--branch"], { cwd, on: machine })` fetches dirty/ahead/behind counts and `git rev-parse --git-dir --git-common-dir` checks worktree status when the folder changes.
- Polls every 1.5s for folder changes and every 6s for status updates; pauses automatically when `window()?.visible === false` and restarts on `render()` when visible again.
- Clicking the pill opens the popup (`openOverlay({ mod: "workspace-branch", kind: "popup", at: "pointer" })`), which runs `git worktree list --porcelain` and lets the user switch (`space.select`) or open (`space.new`) a worktree space, or invoke Herdr's built-in `worktree` dialog (`new` / `remove`).

## Built from

- `mods/workspace-branch/mod.json`: `"place": "none"` and Command Palette entry (`Workspace Branch: Worktrees`).
- `mods/workspace-branch/git.js`: context resolution, `git status --porcelain=v2 --branch` parser, worktree detection via `--git-dir` vs `--git-common-dir`, and `git worktree list --porcelain` parser.
- `mods/workspace-branch/main.js`: `WorkspaceBranch` view handling both the inline toolbar pill and the worktree popup menu.

## Watch out

- Keep `if (checking()) return;` in `init()` and `render()` polling restart so `herdr-app check` does not spawn `git` or timers.
- Inline placement inside the existing bottom toolbar requires cloning `main` (`layout.clone`) because shipped layouts are read-only and reset on restart.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/workspace-branch` exits 0.
- The pill displays the active branch, `WT` badge inside linked worktrees, and dirty/ahead/behind counts, and disappears in non-Git folders.
- Clicking the pill lists all repo worktrees and switches or opens the selected worktree space.
