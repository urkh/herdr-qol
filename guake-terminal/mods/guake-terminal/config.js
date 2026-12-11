import { shared, setShared } from "herdr";

export const CONFIG_KEY = "guake.config";
export const OVERLAY_KEY = "guake.activeOverlay";
export const OVERLAY_SPACE_KEY = "guake.overlaySpace";
export const ACTIVE_TAB_KEY = "guake.activeTabBySpace";
export const TABS_KEY = "guake.tabsBySpace";
export const PREV_FOCUS_KEY = "guake.prevFocus";
export const GUAKE_LABEL = "herdr.guake";
export const GUAKE_SPACE_LABEL = "herdr.guake.space";

export const POSITIONS = ["top", "bottom", "left", "right", "center"];

export const DEFAULT_CONFIG = {
  scope: "space",
  position: "top",
  widthPct: 0.92,
  heightPct: 0.45,
  sideWidthPct: 0.42,
  sideHeightPct: 0.92,
  centerWidthPct: 0.78,
  centerHeightPct: 0.68,
  edgeMargin: 0,
  followCwd: true,
  barPosition: "auto",
  barHeight: 32,
  maximized: false,
};

const NUMERIC_BOUNDS = {
  widthPct: [0.25, 1.0],
  heightPct: [0.15, 0.95],
  sideWidthPct: [0.2, 0.95],
  sideHeightPct: [0.25, 1.0],
  centerWidthPct: [0.25, 1.0],
  centerHeightPct: [0.2, 1.0],
  edgeMargin: [0, 48],
  barHeight: [26, 48],
};

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function normalizeConfig(raw) {
  const cfg = { ...DEFAULT_CONFIG };
  if (!raw || typeof raw !== "object") return cfg;

  if (raw.scope === "space" || raw.scope === "global") cfg.scope = raw.scope;
  if (POSITIONS.includes(raw.position)) cfg.position = raw.position;
  if (raw.barPosition === "auto" || raw.barPosition === "top" || raw.barPosition === "bottom") {
    cfg.barPosition = raw.barPosition;
  }
  if (typeof raw.followCwd === "boolean") cfg.followCwd = raw.followCwd;
  if (typeof raw.maximized === "boolean") cfg.maximized = raw.maximized;

  for (const [key, [min, max]] of Object.entries(NUMERIC_BOUNDS)) {
    if (typeof raw[key] === "number") {
      const val = key === "edgeMargin" || key === "barHeight" ? Math.round(raw[key]) : raw[key];
      cfg[key] = clamp(val, min, max);
    }
  }
  return cfg;
}

export function getConfig() {
  return normalizeConfig(shared(CONFIG_KEY));
}

export function saveConfig(patch) {
  const next = normalizeConfig({ ...getConfig(), ...patch });
  setShared(CONFIG_KEY, next);
  return next;
}

export function resolveBarPosition(config) {
  if (config.barPosition === "top" || config.barPosition === "bottom") {
    return config.barPosition;
  }
  // Top-docked panels place the bar on the bottom edge (Yakuake style); others place it on top.
  return config.position === "top" ? "bottom" : "top";
}
