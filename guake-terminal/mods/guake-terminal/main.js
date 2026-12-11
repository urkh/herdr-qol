import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import {
  checking,
  closeOverlay,
  focused,
  home,
  nextCommand,
  notify,
  props as modProps,
  run,
  setShared,
  shared,
  spaces,
  theme,
} from "herdr";
import {
  DEFAULT_CONFIG,
  OVERLAY_KEY,
  POSITIONS,
  PREV_FOCUS_KEY,
  clamp,
  getConfig,
  resolveBarPosition,
  saveConfig,
} from "./config.js";
import {
  clearOverlayState,
  hideGuakeOverlay,
  killGuakeTerminal,
  openGuakeForCurrentSpace,
  openOrReplaceGuakeOverlay,
  readGuakeTabs,
  resolveCurrentSpace,
  resolveInitialCwd,
  resolveScopeKey,
  restorePrevFocus,
  setActiveGuakeTab,
  spawnGuakeTerminal,
  syncGuakeTabs,
} from "./terminal.js";

const POSITION_META = [
  { id: "top", icon: "↑", tip: "Top (Guake / Yakuake style)" },
  { id: "bottom", icon: "↓", tip: "Bottom drawer" },
  { id: "left", icon: "←", tip: "Left side panel" },
  { id: "right", icon: "→", tip: "Right side panel" },
  { id: "center", icon: "▣", tip: "Centered floating modal" },
];

const IGNORED_KEYS = new Set(["shift", "control", "alt", "platform", "function", "f12"]);

function shortCwd(cwd) {
  if (!cwd) return "~";
  const h = home();
  const display = h && cwd.startsWith(h) ? "~" + cwd.slice(h.length) : cwd;
  const parts = display.split("/").filter(Boolean);
  return parts.length <= 2 ? display : "…/" + parts.slice(-2).join("/");
}

function barButton(id, label, t, { active = false, tip = null, onClick }) {
  return div()
    .id(id)
    .px(6)
    .py(2)
    .rounded(4)
    .text_size(11)
    .font_medium()
    .cursor_pointer()
    .when(active, (el) => el.bg(t.selected).text_color(t.foreground))
    .when(!active, (el) =>
      el.text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
    )
    .when(tip, (el) => el.tooltip(tip))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click((_e, cx) => onClick(cx))
    .child(label);
}

export default class GuakeTerminal extends View {
  init(initProps, cx) {
    const p = { ...(initProps || {}), ...(modProps() || {}) };
    this.role = p.role === "bar" || p.role === "bootstrap" ? p.role : "launcher";
    this.overlayId = p.overlay ?? null;
    this.terminalAddress = p.terminal ?? null;
    this.spaceId = p.spaceId ?? null;
    this.spaceName = p.spaceName ?? null;
    this.showSettings = false;
    this.didInitialFocus = false;
    this.focusHandle = this.role === "bar" ? cx.focus_handle() : null;

    if (checking()) return;

    if (this.role === "launcher") {
      try {
        if (shared(OVERLAY_KEY)) {
          hideGuakeOverlay();
        } else {
          openGuakeForCurrentSpace();
        }
      } catch (err) {
        notify({ title: "Guake Terminal", body: `Error: ${err?.message || err}`, level: "error" });
      } finally {
        if (this.overlayId) {
          try {
            closeOverlay(this.overlayId);
          } catch (_) {}
        }
      }
      return;
    }

    if (this.role === "bootstrap") {
      if (this.overlayId) setShared(OVERLAY_KEY, this.overlayId);
      cx.spawn(async () => {
        try {
          const addr = await spawnGuakeTerminal({
            cwd: p.cwd || "",
            spaceId: p.spaceId ?? null,
            machine: p.machine ?? null,
            scopeKey: p.scopeKey,
          });
          if (this.overlayId && shared(OVERLAY_KEY) !== this.overlayId) return;

          const space = p.spaceId
            ? spaces().find((s) => s.id === p.spaceId) || {
                id: p.spaceId,
                name: p.spaceName || p.spaceId,
                machine: p.machine ?? null,
                folder: p.cwd || "",
              }
            : resolveCurrentSpace();
          openOrReplaceGuakeOverlay(addr, getConfig(), space);
        } catch (err) {
          notify({
            title: "Guake Terminal",
            body: `Failed to start terminal: ${err?.message || err}`,
            level: "error",
          });
          if (!this.overlayId || shared(OVERLAY_KEY) === this.overlayId) {
            hideGuakeOverlay();
          }
        }
      });
      return;
    }

    if (this.overlayId) setShared(OVERLAY_KEY, this.overlayId);
    // Focus immediately in init() so frame 1 paints focused without an extra focus-loss flash.
    this.focusHandle?.focus();

    cx.spawn(async (cx) => {
      for (;;) {
        const cmd = await nextCommand();
        await this.handleCommand(cmd);
        cx.notify();
      }
    });
  }

  close() {
    if (checking()) return;
    if (this.overlayId && shared(OVERLAY_KEY) === this.overlayId) {
      clearOverlayState();
      restorePrevFocus();
    }
  }

  focusOverlayTerminal(cx) {
    if (checking() || !this.focusHandle || !this.terminalAddress) return;
    if (focused()?.terminal === this.terminalAddress || this.focusHandle.is_focused()) return;
    this.focusHandle.focus();
    cx.spawn(async (cx) => {
      await cx.sleep(16);
      if (focused()?.terminal === this.terminalAddress || this.focusHandle.is_focused()) return;
      this.focusHandle.focus();
      cx.notify();
    });
  }

  handleBarKeyDown(event, cx) {
    if (!this.terminalAddress) return;
    const stroke = event?.keystroke || "";
    const key = event?.key || "";
    if (!stroke || IGNORED_KEYS.has(key) || stroke === "f12") return;

    cx.stop_propagation();
    run("terminal.send_key", { terminal: this.terminalAddress, keys: stroke });
  }

  getBarScope(cfgOverride) {
    const config = cfgOverride || getConfig();
    const space = this.spaceId
      ? spaces().find((s) => s.id === this.spaceId) || {
          id: this.spaceId,
          name: this.spaceName || this.spaceId,
          machine: null,
          folder: "",
        }
      : resolveCurrentSpace();
    return { config, space, scopeKey: resolveScopeKey(config, this.spaceId || space?.id) };
  }

  applyConfigAndReopen(patch, targetTerminal) {
    const nextConfig = saveConfig(patch);
    if (Object.prototype.hasOwnProperty.call(patch, "scope")) {
      openGuakeForCurrentSpace();
      return;
    }
    const { space, scopeKey } = this.getBarScope(nextConfig);
    const { tabs, active } = syncGuakeTabs(scopeKey);
    const term = targetTerminal || this.terminalAddress || active || tabs[0];
    if (!term) {
      hideGuakeOverlay();
      return;
    }
    setActiveGuakeTab(scopeKey, term);
    openOrReplaceGuakeOverlay(term, nextConfig, space);
  }

  stepSize(delta) {
    const cfg = getConfig();
    if (cfg.maximized) {
      this.applyConfigAndReopen({ maximized: false });
      return;
    }
    if (cfg.position === "top" || cfg.position === "bottom") {
      this.applyConfigAndReopen({ heightPct: clamp(cfg.heightPct + delta, 0.2, 0.9) });
    } else if (cfg.position === "left" || cfg.position === "right") {
      this.applyConfigAndReopen({ sideWidthPct: clamp(cfg.sideWidthPct + delta, 0.25, 0.9) });
    } else {
      this.applyConfigAndReopen({
        centerWidthPct: clamp(cfg.centerWidthPct + delta, 0.35, 0.95),
        centerHeightPct: clamp(cfg.centerHeightPct + delta, 0.3, 0.95),
      });
    }
  }

  async openNewTab() {
    const { config: cfg, space, scopeKey } = this.getBarScope();
    const { byAddress } = syncGuakeTabs(scopeKey);
    const currentTerm = this.terminalAddress ? byAddress.get(this.terminalAddress) : null;
    const cwd = currentTerm?.cwd || resolveInitialCwd(cfg, shared(PREV_FOCUS_KEY), space);
    const isGlobal = cfg.scope === "global";

    try {
      const addr = await spawnGuakeTerminal({
        cwd,
        spaceId: isGlobal ? null : space?.id ?? null,
        machine: isGlobal ? null : space?.machine ?? null,
        scopeKey,
      });
      openOrReplaceGuakeOverlay(addr, cfg, space);
    } catch (err) {
      notify({
        title: "Guake Terminal",
        body: `Failed to open new tab: ${err?.message || err}`,
        level: "error",
      });
    }
  }

  switchTab(address) {
    if (!address || address === this.terminalAddress) return;
    const { config: cfg, space, scopeKey } = this.getBarScope();
    setActiveGuakeTab(scopeKey, address);
    openOrReplaceGuakeOverlay(address, cfg, space);
  }

  async closeTab(address) {
    const { config: cfg, space, scopeKey } = this.getBarScope();
    const { tabs } = syncGuakeTabs(scopeKey);
    const remaining = tabs.filter((a) => a !== address);

    if (remaining.length > 0) {
      const nextTerm = remaining[0];
      setActiveGuakeTab(scopeKey, nextTerm);
      if (address === this.terminalAddress) {
        openOrReplaceGuakeOverlay(nextTerm, cfg, space);
      }
      await killGuakeTerminal(address);
    } else {
      setActiveGuakeTab(scopeKey, null);
      await killGuakeTerminal(address);
      hideGuakeOverlay();
    }
  }

  cycleTab(step) {
    const { tabs } = syncGuakeTabs(this.getBarScope().scopeKey);
    if (tabs.length <= 1) return;
    const idx = Math.max(0, tabs.indexOf(this.terminalAddress));
    this.switchTab(tabs[(idx + step + tabs.length) % tabs.length]);
  }

  async handleCommand(cmd) {
    if (cmd.startsWith("pos_")) {
      const pos = cmd.slice(4);
      if (POSITIONS.includes(pos)) {
        this.applyConfigAndReopen({ position: pos, maximized: false });
      }
      return;
    }

    switch (cmd) {
      case "next_position": {
        const idx = POSITIONS.indexOf(getConfig().position);
        this.applyConfigAndReopen({
          position: POSITIONS[(idx + 1) % POSITIONS.length],
          maximized: false,
        });
        break;
      }
      case "toggle_maximize":
        this.applyConfigAndReopen({ maximized: !getConfig().maximized });
        break;
      case "new_tab":
        await this.openNewTab();
        break;
      case "next_tab":
        this.cycleTab(1);
        break;
      case "prev_tab":
        this.cycleTab(-1);
        break;
      case "hide":
        hideGuakeOverlay();
        break;
      default:
        break;
    }
  }

  renderSettingsBar(t, cfg) {
    const barLabels = { auto: "Auto", top: "Top", bottom: "Bottom" };
    const nextBarPos =
      cfg.barPosition === "auto" ? "top" : cfg.barPosition === "top" ? "bottom" : "auto";

    return h_flex()
      .items_center()
      .justify_between()
      .w("100%")
      .gap(6)
      .child(
        h_flex()
          .items_center()
          .gap(4)
          .child(
            barButton("settings-back", "← Back", t, {
              active: true,
              onClick: (clickCx) => {
                this.showSettings = false;
                clickCx.notify();
              },
            })
          )
          .child(
            barButton("cfg-scope", cfg.scope === "space" ? "Scope: Space" : "Scope: Global", t, {
              active: cfg.scope === "space",
              tip: "Per Space (isolated per project) or Global (shared)",
              onClick: () =>
                this.applyConfigAndReopen({ scope: cfg.scope === "space" ? "global" : "space" }),
            })
          )
          .child(
            barButton("cfg-margin", cfg.edgeMargin === 0 ? "Edge: Flush" : "Edge: Floating", t, {
              tip: "Toggle between flush edge (0px) and floating margin (12px)",
              onClick: () => this.applyConfigAndReopen({ edgeMargin: cfg.edgeMargin === 0 ? 12 : 0 }),
            })
          )
          .child(
            barButton("cfg-barpos", `Bar: ${barLabels[cfg.barPosition]}`, t, {
              tip: "Position of this control bar inside the overlay",
              onClick: () => this.applyConfigAndReopen({ barPosition: nextBarPos }),
            })
          )
          .child(
            barButton("cfg-cwd", cfg.followCwd ? "CWD: Project" : "CWD: Home", t, {
              active: cfg.followCwd,
              tip: "Start new terminals in the active pane or space folder",
              onClick: (clickCx) => {
                saveConfig({ followCwd: !cfg.followCwd });
                clickCx.notify();
              },
            })
          )
      )
      .child(
        barButton("cfg-reset", "Reset", t, {
          tip: "Restore default position and size",
          onClick: () => this.applyConfigAndReopen({ ...DEFAULT_CONFIG }),
        })
      );
  }

  renderMainBar(t, cfg) {
    const { space, scopeKey } = this.getBarScope(cfg);
    const liveSpace = resolveCurrentSpace();
    const spaceMismatch =
      cfg.scope === "space" && liveSpace && this.spaceId && liveSpace.id !== this.spaceId;
    const { tabs, byAddress } = readGuakeTabs(scopeKey);
    const activeAddr = this.terminalAddress || tabs[0] || null;
    const activeInfo = activeAddr ? byAddress.get(activeAddr) : null;
    const sizePct =
      cfg.position === "top" || cfg.position === "bottom"
        ? Math.round(cfg.heightPct * 100)
        : cfg.position === "left" || cfg.position === "right"
          ? Math.round(cfg.sideWidthPct * 100)
          : Math.round(cfg.centerWidthPct * 100);

    const termFocused = focused()?.terminal === this.terminalAddress;
    const barFocused = Boolean(this.focusHandle?.is_focused());
    const ready = termFocused || barFocused;

    return h_flex()
      .items_center()
      .justify_between()
      .w("100%")
      .gap(6)
      .child(
        h_flex()
          .items_center()
          .gap(4)
          .overflow_hidden()
          .child(
            div()
              .id("g-focus-badge")
              .px(6)
              .py(2)
              .rounded(4)
              .bg(t.surface)
              .text_size(11)
              .font_semibold()
              .text_color(ready ? t.accent : t.muted)
              .tooltip(
                termFocused
                  ? "Terminal focused"
                  : barFocused
                    ? "Keyboard active via bar (click terminal for native cursor focus)"
                    : "Unfocused (click terminal or badge to type)"
              )
              .on_mouse_down("left", (_e, clickCx) => clickCx.stop_propagation())
              .on_click((_e, clickCx) => {
                this.focusHandle?.focus();
                clickCx.notify();
              })
              .child(termFocused ? ">_ ●" : barFocused ? ">_ ⌨" : ">_ ○")
          )
          .when(this.spaceName || space?.name, (el) =>
            el.child(
              div()
                .px(5)
                .py(2)
                .rounded(4)
                .text_size(10)
                .text_color(t.dim)
                .truncate()
                .child(this.spaceName || space.name)
            )
          )
          .when(spaceMismatch, (el) =>
            el.child(
              barButton("g-switch-space", `→ ${liveSpace.name}`, t, {
                tip: `Switch to ${liveSpace.name} terminal`,
                onClick: () => openGuakeForCurrentSpace(),
              })
            )
          )
          .children(
            tabs.map((addr, idx) => {
              const info = byAddress.get(addr);
              const isActive = addr === activeAddr;
              const title = info?.cwd ? `${idx + 1}: ${shortCwd(info.cwd)}` : `${idx + 1}`;
              return h_flex()
                .id(`gtab-${addr}`)
                .items_center()
                .gap(3)
                .px(6)
                .py(2)
                .rounded(4)
                .cursor_pointer()
                .when(isActive, (el) => el.bg(t.selected).text_color(t.foreground))
                .when(!isActive, (el) =>
                  el.text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
                )
                .on_mouse_down("left", (_e, clickCx) => clickCx.stop_propagation())
                .on_click(() => this.switchTab(addr))
                .child(div().text_size(11).truncate().child(title))
                .when(tabs.length > 1 || isActive, (el) =>
                  el.child(
                    div()
                      .id(`gtab-close-${addr}`)
                      .px(2)
                      .rounded(3)
                      .text_size(10)
                      .text_color(t.dim)
                      .hover((s) => s.bg(t.raised).text_color(t.blocked))
                      .tooltip("Close this terminal")
                      .on_mouse_down("left", (_e, clickCx) => clickCx.stop_propagation())
                      .on_click((_e, clickCx) => {
                        clickCx.stop_propagation();
                        clickCx.spawn(() => this.closeTab(addr));
                      })
                      .child("×")
                  )
                );
            })
          )
          .child(
            barButton("gtab-add", "+", t, {
              tip: "New terminal tab",
              onClick: (clickCx) => clickCx.spawn(() => this.openNewTab()),
            })
          )
          .when(tabs.length === 1 && activeInfo?.program?.name, (el) =>
            el.child(
              div().text_size(11).text_color(t.dim).truncate().child(activeInfo.program.name)
            )
          )
      )
      .child(
        h_flex()
          .items_center()
          .gap(2)
          .flex_shrink_0()
          .children(
            POSITION_META.map((pos) =>
              barButton(`gpos-${pos.id}`, pos.icon, t, {
                active: !cfg.maximized && cfg.position === pos.id,
                tip: pos.tip,
                onClick: () => this.applyConfigAndReopen({ position: pos.id, maximized: false }),
              })
            )
          )
          .child(div().w(1).h(12).bg(t.border))
          .child(
            barButton("gsize-dec", "−", t, {
              tip: "Decrease size",
              onClick: () => this.stepSize(-0.1),
            })
          )
          .child(
            div()
              .px(3)
              .text_size(10)
              .text_color(t.dim)
              .child(cfg.maximized ? "MAX" : `${sizePct}%`)
          )
          .child(
            barButton("gsize-inc", "+", t, {
              tip: "Increase size",
              onClick: () => this.stepSize(0.1),
            })
          )
          .child(
            barButton("gsize-max", "⤢", t, {
              active: cfg.maximized,
              tip: "Maximize / restore size",
              onClick: () => this.applyConfigAndReopen({ maximized: !cfg.maximized }),
            })
          )
          .child(
            barButton("g-settings", "⚙", t, {
              active: this.showSettings,
              tip: "Settings (scope, edge, bar, CWD)",
              onClick: (clickCx) => {
                this.showSettings = !this.showSettings;
                clickCx.notify();
              },
            })
          )
          .child(
            barButton("g-hide", "Hide", t, {
              tip: "Hide without closing terminal (F12)",
              onClick: () => hideGuakeOverlay(),
            })
          )
      );
  }

  render() {
    if (this.role === "bootstrap") {
      const t = theme();
      return div()
        .id("guake-bootstrap")
        .size_full()
        .bg(t.background)
        .p(12)
        .text_size(12)
        .text_color(t.muted)
        .child(`Starting terminal${this.spaceName ? ` (${this.spaceName})` : ""}...`);
    }

    if (this.role !== "bar") return div().size_0();

    const t = theme();
    const cfg = getConfig();
    const barPos = resolveBarPosition(cfg);

    return h_flex()
      .id("guake-bar")
      .size_full()
      .items_center()
      .px(8)
      .bg(t.chrome)
      .when(this.focusHandle, (el) =>
        el
          .track_focus(this.focusHandle)
          .tab_index(0)
          .on_key_down((event, keyCx) => this.handleBarKeyDown(event, keyCx))
      )
      .on_size_change((_size, sizeCx) => {
        if (!this.didInitialFocus) {
          this.didInitialFocus = true;
          this.focusOverlayTerminal(sizeCx);
        }
      })
      .when(barPos === "bottom", (el) => el.border_t(1).border_color(t.border))
      .when(barPos === "top", (el) => el.border_b(1).border_color(t.border))
      .child(this.showSettings ? this.renderSettingsBar(t, cfg) : this.renderMainBar(t, cfg));
  }
}
