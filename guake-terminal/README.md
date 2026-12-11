# Guake Terminal for Herdr Desktop (`herdr-app`)

A persistent **Guake / Yakuake**-style floating dropdown terminal for **Herdr Desktop**, built to toggle a quick shell with `F12` over your Claude, Codex, or agent tabs without splitting your workspace or losing your running session.

## Features

- **Instant `F12` toggle** (or any custom key in `keys.json`):
  - On open, you can **type immediately without clicking** (the control bar captures focus as `>_ ⌨` and forwards keys via `terminal.send_key`; the Ghostty cursor appears hollow until you click inside for native focus `>_ ●`).
  - On hide, `herdr-core` keeps your shell, history, and working directory alive in the background and restores keyboard focus to your previous pane/agent.
- **5 live-switchable positions** (1 click from the bar):
  - `↑` **Top** (Guake / Yakuake dropdown)
  - `↓` **Bottom** (bottom drawer)
  - `←` **Left** (left side panel)
  - `→` **Right** (right side panel)
  - `▣` **Center** (centered floating modal)
- **Live size and layout controls**:
  - `−` / `+` buttons (10% steps) and `⤢` (maximize / restore).
  - Quick `⚙` settings strip to toggle flush edge (`0px`) vs floating margin (`12px`), bar placement (`Auto` / `Top` / `Bottom`), and `CWD` (`Project` vs `Home`).
- **Per-Space isolation (default)**: each Herdr Space keeps its own persistent Guake terminal(s) in its own directory (including remote SSH spaces), so separate projects never mix sessions. Switch between `Scope: Space` and `Scope: Global` anytime under `⚙`.
- **Multiple tabs inside the dropdown** (`+`, switch tabs, close tab with `×`).
- **Leaves the default `main` layout untouched** and keeps Guake terminals out of your main sidebar/tab bar.

---

## Previews

| Top (Dark) | Top (Light) | Center |
|---|---|---|
| ![Top Dark](preview-dark-top.png) | ![Top Light](preview-light.png) | ![Center](preview-dark-center.png) |

| Bottom | Left | Right |
|---|---|---|
| ![Bottom](preview-dark-bottom.png) | ![Left](preview-dark-left.png) | ![Right](preview-dark-right.png) |

---

## Installation

1. Copy the mod folder into `~/.config/herdr-app/mods/`:

```bash
cp -r mods/guake-terminal ~/.config/herdr-app/mods/
```

2. Add the shortcut to `~/.config/herdr-app/keys.json` inside the `"global"` section:

```json
{
  "global": {
    "f12": "mod.open:guake-terminal"
  }
}
```

*(If you prefer another key such as `ctrl-\`` or `alt-space`, replace `"f12"` with that chord. If you already have a `keys.json`, merge only that entry into `"global"` without overwriting your existing bindings.)*

3. Verify the mod with Herdr:

```bash
herdr-app check ~/.config/herdr-app/mods/guake-terminal
```

4. Done! Press `F12` in Herdr Desktop (or open the Command Palette and run **Guake Terminal: Toggle**).

---

## Optional `keys.json` commands

While the floating terminal is open, you can also bind direct mod commands under `"global"` or `"mod:guake-terminal"`:

- `guake-terminal.pos_top` / `pos_bottom` / `pos_left` / `pos_right` / `pos_center`
- `guake-terminal.next_position`
- `guake-terminal.toggle_maximize`
- `guake-terminal.new_tab` / `next_tab` / `prev_tab`
- `guake-terminal.hide`

Example:

```json
"mod:guake-terminal": {
  "ctrl-shift-t": "guake-terminal.new_tab",
  "ctrl-shift-p": "guake-terminal.next_position"
}
```
