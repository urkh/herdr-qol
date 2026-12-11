import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  checking,
  closeOverlay,
  home,
  openOverlay,
  props as modProps,
  run,
  spaces,
  theme,
  window as herdrWindow,
} from "herdr";
import { inspectGitState, listWorktrees, resolveActiveContext } from "./git.js";

function normalizePath(p) {
  return String(p || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+$/, "");
}

function shortPath(p) {
  if (!p) return "";
  const h = home();
  const s = h && p.startsWith(h) ? "~" + p.slice(h.length) : p;
  const parts = s.split("/").filter(Boolean);
  return parts.length <= 3 ? s : "…/" + parts.slice(-3).join("/");
}

export default class WorkspaceBranch extends View {
  init(initProps, cx) {
    const p = { ...(initProps || {}), ...(modProps() || {}) };
    this.overlayId = p.overlay ?? null;
    this.isMenu = Boolean(this.overlayId);

    if (this.isMenu) {
      const ctx = resolveActiveContext();
      this.menuCtx = {
        spaceId: p.spaceId ?? ctx.spaceId,
        cwd: p.cwd || ctx.cwd,
        machine: p.machine !== undefined ? p.machine : ctx.machine,
      };
      this.worktrees = [];
      this.loading = true;

      if (checking()) return;
      this.loadWorktrees(cx);
      return;
    }

    this.state = null;
    this.lastKey = null;
    this.tickCount = 0;
    this.inFlight = false;
    this.pollTask = null;

    if (checking()) return;
    this.refresh(cx, true);
    this.startPolling(cx);
  }

  close() {
    this.pollTask?.cancel();
    this.pollTask = null;
  }

  startPolling(cx) {
    if (this.pollTask) return;
    this.pollTask = cx.timer.every(1500, (tickCx) => {
      if (herdrWindow()?.visible === false) {
        this.pollTask?.cancel();
        this.pollTask = null;
        return;
      }
      const ctx = resolveActiveContext();
      const key = `${ctx.machine || ""}:${ctx.cwd}`;
      this.tickCount += 1;
      if (key !== this.lastKey || this.tickCount % 4 === 0) {
        this.refresh(tickCx, key !== this.lastKey);
      }
    });
  }

  refresh(cx, checkWorktree) {
    if (this.inFlight) return;
    const ctx = resolveActiveContext();
    const key = `${ctx.machine || ""}:${ctx.cwd}`;

    if (!ctx.cwd) {
      if (this.state !== null || this.lastKey !== key) {
        this.lastKey = key;
        this.state = null;
        cx.notify();
      }
      return;
    }

    const folderChanged = key !== this.lastKey;
    const prevWorktree = folderChanged ? false : Boolean(this.state?.isWorktree);
    this.inFlight = true;

    cx.spawn(async (asyncCx) => {
      try {
        const next = await inspectGitState(
          ctx.cwd,
          ctx.machine,
          checkWorktree || folderChanged,
          prevWorktree
        );
        this.lastKey = key;
        this.state = next ? { ...next, key, cwd: ctx.cwd, machine: ctx.machine } : null;
        asyncCx.notify();
      } catch (_) {
        this.lastKey = key;
        this.state = null;
        asyncCx.notify();
      } finally {
        this.inFlight = false;
      }
    });
  }

  loadWorktrees(cx) {
    this.loading = true;
    cx.spawn(async (asyncCx) => {
      try {
        this.worktrees = await listWorktrees(this.menuCtx.cwd, this.menuCtx.machine);
      } catch (_) {
        this.worktrees = [];
      } finally {
        this.loading = false;
        asyncCx.notify();
      }
    });
  }

  openWorktreeSpace(wt) {
    if (this.overlayId) closeOverlay(this.overlayId);
    const targetNorm = normalizePath(wt.path);
    const existing = spaces().find(
      (s) => normalizePath(s.folder) === targetNorm && (s.machine ?? null) === this.menuCtx.machine
    );
    if (existing) {
      run("space.select", { id: existing.id });
      return;
    }
    const args = { folder: wt.path };
    if (this.menuCtx.machine) args.machine = this.menuCtx.machine;
    run("space.new", args);
  }

  openBuiltInWorktreeDialog(action) {
    if (this.overlayId) closeOverlay(this.overlayId);
    if (!this.menuCtx.spaceId) return;
    openOverlay({
      mod: "worktree",
      kind: "dialog",
      props: {
        space: this.menuCtx.spaceId,
        folder: this.menuCtx.cwd,
        action,
      },
    });
  }

  renderMenu(t) {
    const activeNorm = normalizePath(this.menuCtx.cwd);
    const allSpaces = spaces();

    return v_flex()
      .id("wb-menu")
      .size_full()
      .bg(t.popover)
      .p(10)
      .gap(8)
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(
            div()
              .text_size(12)
              .font_semibold()
              .text_color(t.foreground)
              .child("Git Worktrees")
          )
          .child(
            div()
              .id("wb-close")
              .px(5)
              .py(1)
              .rounded(4)
              .text_size(12)
              .text_color(t.muted)
              .cursor_pointer()
              .hover((s) => s.bg(t.hover).text_color(t.foreground))
              .on_click(() => closeOverlay(this.overlayId))
              .child("×")
          )
      )
      .child(
        v_flex()
          .flex_1()
          .gap(4)
          .overflow_y_scrollbar()
          .when(this.loading, (el) =>
            el.child(div().text_size(11).text_color(t.muted).p(6).child("Loading worktrees..."))
          )
          .when(!this.loading && this.worktrees.length === 0, (el) =>
            el.child(
              div().text_size(11).text_color(t.muted).p(6).child("No git worktrees found.")
            )
          )
          .when(!this.loading && this.worktrees.length > 0, (el) =>
            el.children(
              this.worktrees.map((wt, idx) => {
                const wtNorm = normalizePath(wt.path);
                const isCurrent =
                  activeNorm === wtNorm || activeNorm.startsWith(wtNorm + "/");
                const linkedSpace = allSpaces.find(
                  (s) =>
                    normalizePath(s.folder) === wtNorm &&
                    (s.machine ?? null) === this.menuCtx.machine
                );
                const label = wt.branch || (wt.head ? `@${wt.head}` : "detached");

                return h_flex()
                  .id(`wb-wt-${idx}`)
                  .items_center()
                  .justify_between()
                  .gap(8)
                  .px(8)
                  .py(6)
                  .rounded(5)
                  .cursor_pointer()
                  .when(isCurrent, (r) => r.bg(t.selected))
                  .when(!isCurrent, (r) => r.hover((s) => s.bg(t.hover)))
                  .on_click(() => this.openWorktreeSpace(wt))
                  .child(
                    v_flex()
                      .gap(1)
                      .overflow_hidden()
                      .child(
                        h_flex()
                          .items_center()
                          .gap(5)
                          .child(
                            div()
                              .px(4)
                              .py(1)
                              .rounded(3)
                              .bg(t.surface)
                              .text_size(9)
                              .font_semibold()
                              .text_color(wt.isMain ? t.muted : t.accent)
                              .child(wt.isMain ? "MAIN" : "WT")
                          )
                          .child(
                            div()
                              .text_size(12)
                              .font_medium()
                              .text_color(t.foreground)
                              .truncate()
                              .child(label)
                          )
                      )
                      .child(
                        div()
                          .text_size(10)
                          .text_color(t.dim)
                          .truncate()
                          .child(shortPath(wt.path))
                      )
                  )
                  .child(
                    div()
                      .text_size(10)
                      .text_color(isCurrent ? t.accent : t.muted)
                      .child(isCurrent ? "Current" : linkedSpace ? "Switch" : "Open")
                  );
              })
            )
          )
      )
      .when(this.menuCtx.spaceId, (el) =>
        el.child(
          h_flex()
            .items_center()
            .justify_between()
            .pt(6)
            .border_t(1)
            .border_color(t.border)
            .gap(6)
            .child(
              div()
                .id("wb-new-wt")
                .px(8)
                .py(4)
                .rounded(4)
                .bg(t.surface)
                .text_size(11)
                .text_color(t.foreground)
                .cursor_pointer()
                .hover((s) => s.bg(t.hover))
                .on_click(() => this.openBuiltInWorktreeDialog("new"))
                .child("+ New worktree")
            )
            .child(
              div()
                .id("wb-rm-wt")
                .px(8)
                .py(4)
                .rounded(4)
                .text_size(11)
                .text_color(t.muted)
                .cursor_pointer()
                .hover((s) => s.bg(t.hover).text_color(t.blocked))
                .on_click(() => this.openBuiltInWorktreeDialog("remove"))
                .child("Remove...")
            )
        )
      );
  }

  render(cx) {
    const t = theme();
    if (this.isMenu) return this.renderMenu(t);

    if (!checking() && !this.pollTask && herdrWindow()?.visible !== false) {
      try {
        this.startPolling(cx);
      } catch (_) {}
    }

    const ctx = resolveActiveContext();
    const key = `${ctx.machine || ""}:${ctx.cwd}`;
    const matched = this.state && this.state.key === key ? this.state : null;

    if (matched && !matched.isRepo) {
      return h_flex().id("wb-root").size_full();
    }

    const branch = matched?.branch || ctx.fallbackBranch;
    if (!branch) {
      return h_flex().id("wb-root").size_full();
    }

    const isWorktree = Boolean(matched?.isWorktree);
    const ahead = matched?.ahead || 0;
    const behind = matched?.behind || 0;
    const dirty = matched?.dirty || 0;

    const tipParts = [`Branch: ${branch}`];
    if (isWorktree) tipParts.push("Git worktree");
    if (dirty > 0) tipParts.push(`${dirty} uncommitted change${dirty === 1 ? "" : "s"}`);
    if (ahead > 0) tipParts.push(`${ahead} ahead`);
    if (behind > 0) tipParts.push(`${behind} behind`);
    tipParts.push("Click to view / switch worktrees");

    const pill = h_flex()
      .id("wb-pill")
      .items_center()
      .gap(5)
      .px(6)
      .py(2)
      .rounded(4)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .tooltip(tipParts.join(" · "))
      .on_click(() => {
        openOverlay({
          mod: "workspace-branch",
          kind: "popup",
          width: 320,
          height: 280,
          at: "pointer",
          props: {
            spaceId: ctx.spaceId,
            cwd: ctx.cwd,
            machine: ctx.machine,
          },
        });
      })
      .when(isWorktree, (el) =>
        el.child(
          div()
            .px(4)
            .py(1)
            .rounded(3)
            .bg(t.surface)
            .text_size(9)
            .font_semibold()
            .text_color(t.accent)
            .child("WT")
        )
      )
      .child(
        div()
          .text_size(11)
          .text_color(t.foreground)
          .truncate()
          .child(`⎇ ${branch}`)
      )
      .when(dirty > 0, (el) =>
        el.child(div().text_size(10).text_color(t.working).child(`•${dirty}`))
      )
      .when(ahead > 0, (el) =>
        el.child(div().text_size(10).text_color(t.accent).child(`↑${ahead}`))
      )
      .when(behind > 0, (el) =>
        el.child(div().text_size(10).text_color(t.blocked).child(`↓${behind}`))
      );

    return h_flex().id("wb-root").size_full().items_center().px(4).child(pill);
  }
}
