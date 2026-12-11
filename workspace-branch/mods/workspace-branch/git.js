import { exec, focused, panes, spaces } from "herdr";

function normalizeGitPath(p) {
  return String(p || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+$/, "");
}

export function resolveActiveContext() {
  const f = focused();
  const allSpaces = spaces();
  const allPanes = panes();

  const space =
    (f?.space && allSpaces.find((s) => s.id === f.space)) ||
    allSpaces.find((s) => s.active) ||
    allSpaces[0] ||
    null;

  const pane =
    (f?.pane && allPanes.find((p) => p.pane === f.pane)) ||
    allPanes.find((p) => p.focused) ||
    null;

  return {
    space,
    spaceId: space?.id ?? null,
    machine: space?.machine ?? null,
    cwd: pane?.cwd || f?.cwd || space?.folder || "",
    fallbackBranch: pane?.branch || space?.branch || null,
  };
}

export function parseStatusV2(stdout) {
  let branch = null;
  let oid = null;
  let ahead = 0;
  let behind = 0;
  let dirty = 0;

  for (const line of String(stdout || "").split(/\r?\n/)) {
    if (!line) continue;
    if (line.startsWith("# branch.oid ")) {
      oid = line.slice(13).trim();
    } else if (line.startsWith("# branch.head ")) {
      branch = line.slice(14).trim();
    } else if (line.startsWith("# branch.ab ")) {
      const m = line.match(/\+(\d+)\s+-(\d+)/);
      if (m) {
        ahead = Number(m[1]) || 0;
        behind = Number(m[2]) || 0;
      }
    } else if (!line.startsWith("#")) {
      dirty += 1;
    }
  }

  if (branch === "(detached)") {
    branch = oid && oid !== "(initial)" ? `@${oid.slice(0, 7)}` : "detached";
  }

  return { branch, ahead, behind, dirty };
}

export async function inspectGitState(cwd, machine, includeWorktreeCheck = false, prevWorktree = false) {
  if (!cwd) return null;

  const statusRes = await exec("git", ["status", "--porcelain=v2", "--branch"], {
    cwd,
    on: machine,
    timeout: 4000,
  });

  if (statusRes.code !== 0) {
    return { isRepo: false, branch: null, isWorktree: false, ahead: 0, behind: 0, dirty: 0 };
  }

  const parsed = parseStatusV2(statusRes.stdout);
  let isWorktree = prevWorktree;

  if (includeWorktreeCheck) {
    const wtRes = await exec("git", ["rev-parse", "--git-dir", "--git-common-dir"], {
      cwd,
      on: machine,
      timeout: 3000,
    });
    if (wtRes.code === 0) {
      const lines = wtRes.stdout.trim().split(/\r?\n/);
      if (lines.length >= 2) {
        const gitDir = normalizeGitPath(lines[0]);
        const commonDir = normalizeGitPath(lines[1]);
        isWorktree = Boolean(gitDir && commonDir && gitDir !== commonDir);
      }
    }
  }

  return { isRepo: true, isWorktree, ...parsed };
}

export async function listWorktrees(cwd, machine) {
  if (!cwd) return [];

  const res = await exec("git", ["worktree", "list", "--porcelain"], {
    cwd,
    on: machine,
    timeout: 4000,
  });
  if (res.code !== 0) return [];

  const entries = [];
  let current = null;

  for (const line of res.stdout.split(/\r?\n/)) {
    if (!line.trim()) {
      if (current?.path) entries.push(current);
      current = null;
      continue;
    }
    if (line.startsWith("worktree ")) {
      current = {
        path: line.slice(9).trim(),
        branch: null,
        detached: false,
        bare: false,
        isMain: entries.length === 0,
      };
    } else if (current) {
      if (line.startsWith("branch ")) {
        current.branch = line.slice(7).trim().replace(/^refs\/heads\//, "");
      } else if (line === "detached") {
        current.detached = true;
      } else if (line === "bare") {
        current.bare = true;
      } else if (line.startsWith("HEAD ") && !current.branch) {
        current.head = line.slice(5).trim().slice(0, 7);
      }
    }
  }
  if (current?.path) entries.push(current);

  return entries.filter((w) => !w.bare);
}
