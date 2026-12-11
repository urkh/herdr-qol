# Guake Terminal

A persistent Guake/Yakuake-style dropdown and edge-docked quick terminal overlay for `herdr-app`, toggled globally with `F12` (or any configured key) without splitting your active Claude, Codex, or agent tab, and configurable in place to dock to the top, bottom, left, right, or center of the window.

![Guake Terminal](preview.png)

## What you see

- A single floating `window` overlay sized and anchored to one of five positions:
  - **Top** (`↑`, default): 92% window width, 45% height, centered horizontally and flush with the top edge (`0 px` margin).
  - **Bottom** (`↓`): 92% width, 45% height, centered horizontally against the bottom edge.
  - **Left** (`←`) / **Right** (`→`): 42% width, 92% height, vertically centered on the chosen side edge.
  - **Center** (`▣`): 78% width, 68% height, centered in the window.
- Inside the overlay column:
  - A `32 px` theme-colored control bar (`t.chrome`, `1 px` `t.border` divider toward the terminal) containing:
    - Left: `>_` accent/focus badge, active space name pill (plus quick `→ <space>` switcher if the window changed spaces while open), numbered terminal tab pills (`1: ~/...`) with active `t.selected` highlight and `×` close button, plus `+` to add another persistent shell tab in that space.
    - Right: 5 position buttons (`↑`, `↓`, `←`, `→`, `▣`), size step buttons (`−`, current `%` or `MAX`, `+`), maximize toggle (`⤢`), inline settings toggle (`⚙`), and `Hide` (`F12`).
  - A live terminal block filling the remaining space.

## How it behaves

- Pressing `F12` (`mod.open:guake-terminal`) toggles the overlay:
  - When closed: snapshots the currently focused pane/terminal (`guake.prevFocus`), reuses an existing live `herdr.guake=1` terminal (or opens the `kind: "window"` overlay in `bootstrap` mode while `hc run --keep` spawns one in the focused pane's `cwd` / `space.folder`), closes the launcher dialog immediately, and captures keyboard focus on the bar (`FocusHandle`) so typing works right away via `on_key_down` forwarding (`terminal.send_key`), showing `>_ ⌨` in the bar (`>_ ●` once clicked directly into the terminal).
  - When open: closes the overlay without killing the terminal (`herdr-core` keeps it running in the background) and restores keyboard focus to `guake.prevFocus`.
- Clicking any position button (`↑`, `↓`, `←`, `→`, `▣`), size step (`−` / `+` in `10%` increments), maximize (`⤢`), or tab pill updates shared config/tab state and seamlessly replaces the window overlay in the new geometry while keeping all running shell sessions intact.
- Clicking `⚙` swaps the bar inline to settings controls: scope (`Space` vs `Global`), edge margin (`0 px` flush vs `12 px` floating), bar placement (`Auto` = bottom when docked `top`, top otherwise; `Top`; `Bottom`), `CWD` (`Project` vs `Home`), and `Reset`.
- Clicking `×` on a tab kills that `herdr-core` terminal (`hc kill`) and switches to a remaining tab or hides the overlay if none remain. Exiting the last shell naturally auto-closes the overlay and clears state via `close()`.
- Dragging empty space on the bar moves the window; all buttons call `cx.stop_propagation()` on `on_mouse_down("left")`.

## Built from

- `mods/guake-terminal/mod.json`: `"place": "none"`, `1x1` launcher overlay, and Command Palette entry (`Guake Terminal: Toggle`).
- `mods/guake-terminal/main.js`: single `View` class serving `"launcher"` (on `mod.open`), `"bootstrap"` (async terminal spawn placeholder), and `"bar"` (inside `openOverlay({ kind: "window", layout })`), plus `nextCommand()` handlers (`pos_top`, `pos_bottom`, `pos_left`, `pos_right`, `pos_center`, `next_position`, `toggle_maximize`, `new_tab`, `next_tab`, `prev_tab`, `hide`).
- `mods/guake-terminal/config.js`: persistent `shared("guake.config")` defaults, table-driven bounds normalization, and `"auto"` bar placement logic.
- `mods/guake-terminal/geometry.js`: reads `window.viewport_size()` and computes exact `{ width, height, at: { x, y } }` plus the `column` layout tree.
- `mods/guake-terminal/terminal.js`: `hc` spawning (`--keep`, `--label herdr.guake=1`, `--label herdr.guake.space=<spaceId>`, plus `--on <machine>` for SSH spaces, omitting `herdr.space`/`herdr.tab` so terminals stay hidden from normal tabs), per-space `terminals()` reconciliation, `mountGuakeWindow`/`openGuakeForCurrentSpace`, and focus snapshot/restore via `focused()` + `run("pane.focus", ...)`.
- `keys.json`: binds `"f12": "mod.open:guake-terminal"` in `"global"`.

## Watch out

- Never call `setShared()` inside `render()`; use read-only `readGuakeTabs()` in `render()` and `syncGuakeTabs()` in `init()`/handlers.
- Keep `if (checking()) return;` in `init()` and `close()` so `herdr-app check` does not spawn terminals or open overlays.
- Close the launcher overlay *after* `openOverlay()` returns, because closing a view cancels its own `cx.spawn` tasks; focus the terminal from the newly mounted bar view's `init()`.
- `openOverlay({ kind: "window" })` does not focus its inner terminal block automatically, and `pane.focus { terminal }` only targets main layout blocks or tab panes (failing with `"no such pane"` on overlay windows). Focusing the bar's `FocusHandle` and forwarding `KeyEvent.keystroke` via `terminal.send_key` lets the user type immediately on `F12`; the terminal cursor remains hollow until clicked directly, which is expected.
- `hc run --keep` may require `-- <shell>` on some setups; `spawnGuakeTerminal` tries default shell first and falls back to `-- $SHELL` (or `pwsh` on Windows).

## Done when

- `herdr-app check ~/.config/herdr-app/mods/guake-terminal` exits 0 without errors.
- Pressing `F12` over any Claude/Codex/agent tab opens the terminal docked at the top with immediate keyboard focus.
- Running a command or typing half a line, pressing `F12` to hide, switching tabs/spaces, and pressing `F12` again shows the exact same terminal session and restores focus back to the agent when hidden.
- Clicking `↑`, `↓`, `←`, `→`, `▣` and `−`/`+`/`⤢` repositions and resizes the overlay live without losing terminal output.
