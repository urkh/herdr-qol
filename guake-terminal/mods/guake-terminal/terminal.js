import {
  hc,
  home,
  panes,
  spaces,
  terminals,
  focused,
  run,
  shared,
  setShared,
  openOverlay,
  closeOverlay,
  window as herdrWindow,
} from "herdr";
import {
  ACTIVE_TAB_KEY,
  GUAKE_LABEL,
  GUAKE_SPACE_LABEL,
  OVERLAY_KEY,
  OVERLAY_SPACE_KEY,
  PREV_FOCUS_KEY,
  TABS_KEY,
  getConfig,
} from "./config.js";
import {
  buildGuakeLayout,
  computeOverlayGeometry,
  readViewportSize,
} from "./geometry.js";

function isTerminalLive(t) {
  if (!t?.address) return false;
  const state = String(t.state || "").toLowerCase();
  return state !== "exited" && state !== "killed" && state !== "closed" && state !== "dead";
}

function readSharedMap(key) {
  const val = shared(key);
  return val && typeof val === "object" && !Array.isArray(val) ? val : {};
}

export function resolveCurrentSpace() {
  const f = focused();
  const all = spaces();
  if (f?.space) {
    const match = all.find((s) => s.id === f.space);
    if (match) return match;
  }
  return all.find((s) => s.active) || all[0] || null;
}

export function resolveScopeKey(config, spaceId) {
  if (config?.scope === "global") return "__global__";
  return spaceId || resolveCurrentSpace()?.id || "__global__";
}

export function listGuakeTerminals(scopeKey) {
  return terminals().filter((t) => {
    if (!isTerminalLive(t) || t.labels?.[GUAKE_LABEL] !== "1") return false;
    if (!scopeKey || scopeKey === "__global__") return true;
    return t.labels[GUAKE_SPACE_LABEL] === scopeKey;
  });
}

export function readGuakeTabs(scopeKey) {
  const key = scopeKey || "__global__";
  const live = listGuakeTerminals(key);
  const liveMap = new Map(live.map((t) => [t.address, t]));
  const stored = readSharedMap(TABS_KEY)[key];
  const activeMap = readSharedMap(ACTIVE_TAB_KEY);

  const merged = [];
  const seen = new Set();

  if (Array.isArray(stored)) {
    for (const addr of stored) {
      if (typeof addr === "string" && liveMap.has(addr) && !seen.has(addr)) {
        seen.add(addr);
        merged.push(addr);
      }
    }
  }
  for (const t of live) {
    if (!seen.has(t.address)) {
      seen.add(t.address);
      merged.push(t.address);
    }
  }

  let active = activeMap[key];
  if (!active || !liveMap.has(active)) {
    active = merged[0] ?? null;
  }

  return { scopeKey: key, tabs: merged, active, byAddress: liveMap };
}

export function setActiveGuakeTab(scopeKey, address) {
  const key = scopeKey || "__global__";
  setShared(ACTIVE_TAB_KEY, { ...readSharedMap(ACTIVE_TAB_KEY), [key]: address });
}

export function syncGuakeTabs(scopeKey) {
  const state = readGuakeTabs(scopeKey);
  setShared(TABS_KEY, { ...readSharedMap(TABS_KEY), [state.scopeKey]: state.tabs });
  setActiveGuakeTab(state.scopeKey, state.active);
  return state;
}

function parseAddressFromHc(stdout, knownBefore, scopeKey) {
  const text = (stdout || "").trim();
  if (text) {
    try {
      const parsed = JSON.parse(text);
      const addr = parsed?.address || parsed?.terminal || parsed?.id;
      if (typeof addr === "string" && addr.length > 0) return addr;
    } catch (_) {
      const match = text.match(/\b(?:[a-z0-9_-]+\/)?t\d+[a-z0-9]*\b/i);
      if (match) return match[0];
    }
  }
  const created = listGuakeTerminals(scopeKey).find((t) => !knownBefore.has(t.address));
  return created ? created.address : null;
}

function defaultShell() {
  if (herdrWindow()?.platform === "windows") return "pwsh";
  return globalThis.process?.env?.SHELL || "/bin/bash";
}

export async function spawnGuakeTerminal({ cwd, spaceId, machine, scopeKey } = {}) {
  const key = scopeKey || spaceId || "__global__";
  const before = new Set(listGuakeTerminals(key).map((t) => t.address));
  const targetCwd = cwd || (machine ? "" : home());

  const args = ["run", "--json", "--keep"];
  if (machine) args.push("--on", machine);
  if (targetCwd) args.push("--cwd", targetCwd);
  args.push("--label", `${GUAKE_LABEL}=1`);
  if (spaceId) args.push("--label", `${GUAKE_SPACE_LABEL}=${spaceId}`);

  let res = await hc(args);
  if (res.code !== 0) {
    res = await hc([...args, "--", defaultShell()]);
  }
  if (res.code !== 0) {
    throw new Error(res.stderr?.trim() || res.stdout?.trim() || "hc run failed");
  }

  const addr = parseAddressFromHc(res.stdout, before, key);
  if (!addr) {
    throw new Error("Could not determine spawned terminal address");
  }

  const tabsBySpace = readSharedMap(TABS_KEY);
  const stored = Array.isArray(tabsBySpace[key]) ? tabsBySpace[key] : [];
  if (!stored.includes(addr)) {
    setShared(TABS_KEY, { ...tabsBySpace, [key]: [...stored, addr] });
  }
  setActiveGuakeTab(key, addr);
  return addr;
}

export function capturePrevFocus() {
  const cur = focused();
  if (!cur) return null;
  const guakeSet = new Set(listGuakeTerminals("__global__").map((t) => t.address));
  if (cur.terminal && guakeSet.has(cur.terminal)) {
    return shared(PREV_FOCUS_KEY) || null;
  }
  const snapshot = {
    space: cur.space || null,
    pane: cur.pane || null,
    terminal: cur.terminal || null,
    cwd: cur.cwd || null,
  };
  setShared(PREV_FOCUS_KEY, snapshot);
  return snapshot;
}

export function restorePrevFocus() {
  const prev = shared(PREV_FOCUS_KEY);
  if (!prev) return;
  try {
    const livePanes = panes();
    if (prev.pane && livePanes.some((p) => p.pane === prev.pane)) {
      run("pane.focus", { pane: prev.pane });
    } else if (prev.terminal && livePanes.some((p) => p.terminal === prev.terminal)) {
      run("pane.focus", { terminal: prev.terminal });
    }
  } catch (_) {}
}

export function resolveInitialCwd(config, prev, space) {
  if (config.followCwd && prev?.cwd && (!space?.id || prev.space === space.id)) {
    return prev.cwd;
  }
  if (space?.folder) return space.folder;
  return space?.machine ? "" : home();
}

export function clearOverlayState() {
  setShared(OVERLAY_KEY, null);
  setShared(OVERLAY_SPACE_KEY, null);
}

function mountGuakeWindow(config, scopeKey, overlayBody) {
  const { width, height, at } = computeOverlayGeometry(readViewportSize(), config);
  const oldId = shared(OVERLAY_KEY);

  const newId = openOverlay({
    kind: "window",
    width,
    height,
    at,
    ...overlayBody,
  });

  setShared(OVERLAY_KEY, newId);
  setShared(OVERLAY_SPACE_KEY, scopeKey);
  if (oldId && oldId !== newId) {
    try {
      closeOverlay(oldId);
    } catch (_) {}
  }
  return newId;
}

export function openOrReplaceGuakeOverlay(terminalAddress, configOverride, spaceMeta) {
  const config = configOverride || getConfig();
  const space = spaceMeta || resolveCurrentSpace();
  const scopeKey = resolveScopeKey(config, space?.id);
  const isGlobal = config.scope === "global";

  return mountGuakeWindow(config, scopeKey, {
    layout: buildGuakeLayout(terminalAddress, config, {
      spaceId: isGlobal ? null : space?.id ?? null,
      spaceName: isGlobal ? "Global" : space?.name || null,
    }),
  });
}

export function hideGuakeOverlay() {
  const activeId = shared(OVERLAY_KEY);
  clearOverlayState();
  if (activeId) {
    try {
      closeOverlay(activeId);
    } catch (_) {}
  }
  restorePrevFocus();
}

export function openGuakeForCurrentSpace() {
  const config = getConfig();
  const prev = capturePrevFocus();
  const space = resolveCurrentSpace();
  const scopeKey = resolveScopeKey(config, space?.id);
  const { tabs, active } = syncGuakeTabs(scopeKey);
  const target = active || tabs[0] || null;

  if (target) {
    return openOrReplaceGuakeOverlay(target, config, space);
  }

  const isGlobal = config.scope === "global";
  return mountGuakeWindow(config, scopeKey, {
    mod: "guake-terminal",
    props: {
      role: "bootstrap",
      spaceId: isGlobal ? null : space?.id ?? null,
      spaceName: isGlobal ? "Global" : space?.name || null,
      scopeKey,
      cwd: resolveInitialCwd(config, prev, space),
      machine: isGlobal ? null : space?.machine ?? null,
    },
  });
}

export async function killGuakeTerminal(address) {
  if (!address) return;
  try {
    await hc(["kill", address]);
  } catch (_) {
    try {
      run("terminal.kill", { terminal: address });
    } catch (_) {}
  }
}
