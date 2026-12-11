# Workspace Branch for Herdr Desktop (`herdr-app`)

A compact bottom-toolbar mod for **Herdr Desktop** showing the active space/pane's **Git branch**, **worktree badge (`WT`)**, and **quick Git status** (uncommitted changes, ahead/behind counts), with a click popup to switch or manage Git worktrees.

## Features

- **Live branch & quick status:** displays `⎇ <branch>` with `•N` (uncommitted changes), `↑N` (ahead), and `↓N` (behind), hidden automatically when the active folder is not a Git repository.
- **Worktree awareness:** detects linked Git worktrees (`git rev-parse --git-dir` vs `--git-common-dir`) and shows a `WT` badge when you are inside a worktree checkout.
- **1-click worktree popup:** click the pill (or run **Workspace Branch: Worktrees** from the Command Palette) to list all `git worktree list` checkouts, switch to an existing Space or open a new Space for any worktree, or launch Herdr's built-in **New worktree** / **Remove...** dialogs.
- **Remote SSH compatible:** uses `exec("git", ..., { cwd, on: machine })` and pauses polling automatically while the window is hidden.

---

## Previews

| Toolbar Pill | Worktrees Popup |
|---|---|
| ![Toolbar Pill](preview.png) | ![Worktrees Popup](preview_2.png) |

---

## Installation (inside the bottom toolbar)

Because Herdr's built-in `main` layout is read-only, clone it once into a personal layout and place the `workspace-branch` block inside the bottom toolbar row:

1. Copy the mod folder into `~/.config/herdr-app/mods/`:

```bash
cp -r mods/workspace-branch ~/.config/herdr-app/mods/
```

2. Verify the mod:

```bash
herdr-app check ~/.config/herdr-app/mods/workspace-branch
```

3. Clone `main` to a personal layout (e.g. `main-qol`):

```bash
herdr-app do layout.clone '{"name":"main","as":"main-qol"}'
```

4. Update the `work-bottom` row in `~/.config/herdr-app/layouts/main-qol.json` to `32 px` height (matching `sidebar-footer`) and place `workspace-branch` inside its `children`:

```json
{
  "id": "work-bottom",
  "type": "row",
  "size": { "px": 32 },
  "padding": [0, 8],
  "children": [
    {
      "id": "workspace-branch",
      "type": "block",
      "content": { "mod": "workspace-branch" }
    }
  ]
}
```
