import { clamp, resolveBarPosition } from "./config.js";

export function readViewportSize() {
  try {
    const win = typeof window !== "undefined" ? window : globalThis.window;
    const vp = win?.viewport_size?.();
    if (vp && vp.width > 100 && vp.height > 100) {
      return { width: vp.width, height: vp.height };
    }
  } catch (_) {}
  return { width: 1280, height: 800 };
}

export function computeOverlayGeometry(viewport, config) {
  const vw = Math.max(360, Math.round(viewport.width));
  const vh = Math.max(240, Math.round(viewport.height));
  const m = clamp(Math.round(config.edgeMargin || 0), 0, 48);

  if (config.maximized) {
    return {
      width: Math.max(320, vw - m * 2),
      height: Math.max(200, vh - m * 2),
      at: { x: m, y: m },
    };
  }

  if (config.position === "left" || config.position === "right") {
    const width = Math.max(280, Math.round((vw - m) * clamp(config.sideWidthPct, 0.2, 0.95)));
    const height = Math.max(220, Math.round((vh - m * 2) * clamp(config.sideHeightPct, 0.25, 1.0)));
    return {
      width,
      height,
      at: {
        x: config.position === "left" ? m : Math.max(0, vw - width - m),
        y: Math.round((vh - height) / 2),
      },
    };
  }

  if (config.position === "center") {
    const width = Math.max(320, Math.round(vw * clamp(config.centerWidthPct, 0.25, 1.0)));
    const height = Math.max(220, Math.round(vh * clamp(config.centerHeightPct, 0.2, 1.0)));
    return {
      width,
      height,
      at: {
        x: Math.round((vw - width) / 2),
        y: Math.round((vh - height) / 2),
      },
    };
  }

  // "top" (default) and "bottom"
  const width = Math.max(320, Math.round((vw - m * 2) * clamp(config.widthPct, 0.25, 1.0)));
  const height = Math.max(180, Math.round((vh - m) * clamp(config.heightPct, 0.15, 0.95)));
  return {
    width,
    height,
    at: {
      x: Math.round((vw - width) / 2),
      y: config.position === "bottom" ? Math.max(0, vh - height - m) : m,
    },
  };
}

export function buildGuakeLayout(terminalAddress, config, meta = {}) {
  const barBlock = {
    type: "block",
    size: { px: config.barHeight },
    content: {
      mod: "guake-terminal",
      props: {
        role: "bar",
        terminal: terminalAddress,
        spaceId: meta.spaceId ?? null,
        spaceName: meta.spaceName ?? null,
      },
    },
  };
  const termBlock = { type: "block", content: { terminal: terminalAddress } };
  const barPos = resolveBarPosition(config);

  return {
    type: "column",
    background: "background",
    children: barPos === "bottom" ? [termBlock, barBlock] : [barBlock, termBlock],
  };
}
