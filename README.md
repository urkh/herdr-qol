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

## Quick Install

Copy any mod's `mods/<name>` folder into `~/.config/herdr-app/mods/`:

```bash
git clone https://github.com/urkh/herdr-qol.git
cp -r herdr-qol/guake-terminal/mods/guake-terminal ~/.config/herdr-app/mods/
```

Merge the shortcuts from that mod's `keys.json` (for example, `"f12": "mod.open:guake-terminal"` inside `"global"`) into `~/.config/herdr-app/keys.json`, then verify:

```bash
herdr-app check ~/.config/herdr-app/mods/guake-terminal
```

---

## Repository Structure

```text
herdr-qol/
├── README.md
└── guake-terminal/
    ├── README.md
    ├── RECIPE.md
    ├── keys.json
    ├── preview.png
    └── mods/
        └── guake-terminal/
            ├── mod.json
            ├── main.js
            ├── config.js
            ├── geometry.js
            └── terminal.js
```
