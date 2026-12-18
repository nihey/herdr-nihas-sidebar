import { homedir } from "node:os";
import { basename, dirname, isAbsolute, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { readState, writeState } from "./state.mts";

export type TabPane = {
  tab_id: string;
  pane_id: string;
  terminal_id?: string;
  cwd?: string | null;
  foreground_cwd?: string | null;
};
export type MatchProject = (folder: string) => string | undefined;
type Assignment = { tab: string; terminals: string[]; project: string };

export function displayName(s: string) {
  return stripVTControlCharacters(s)
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Prefer the closest matching directory. Never evaluate or open a reported path.
export function directoryProject(panes: TabPane[], match: MatchProject) {
  const names = new Set<string>();
  for (const p of panes) {
    const cwd = p.cwd || p.foreground_cwd;
    if (!cwd || !isAbsolute(cwd)) return;
    const home = homedir();
    let project: string | undefined;
    for (
      let dir = resolve(cwd);
      dir !== home && dir !== dirname(dir);
      dir = dirname(dir)
    ) {
      project = match(basename(dir));
      if (project) break;
    }
    if (!project) return;
    names.add(project);
  }
  if (names.size === 1) return [...names][0];
}

function activeAssignments(file: string, panes: TabPane[]) {
  const stored = readState(file);
  if (stored === undefined) return [];
  if (
    !Array.isArray(stored) ||
    !stored.every(
      (entry) =>
        typeof entry?.tab === "string" &&
        typeof entry.project === "string" &&
        entry.project &&
        displayName(entry.project) === entry.project &&
        Array.isArray(entry.terminals) &&
        entry.terminals.every((id: unknown) => typeof id === "string" && id),
    )
  )
    throw new Error("Invalid tab group data");
  // Herdr can reuse a tab ID after a restart. Verify a terminal still belongs to it.
  const current = Map.groupBy(panes, (p) => p.tab_id);
  return (stored as Assignment[]).filter((entry) =>
    current
      .get(entry.tab)
      ?.some((p) => p.terminal_id && entry.terminals.includes(p.terminal_id)),
  );
}

export function tabGroups(file: string, panes: TabPane[], strict = false) {
  try {
    return new Map(
      activeAssignments(file, panes).map((e) => [e.tab, e.project]),
    );
  } catch (error) {
    // A damaged preference file must not make live terminals disappear.
    if (strict) throw error;
    return new Map<string, string>();
  }
}

export function setTabGroup(
  file: string,
  panes: TabPane[],
  tab: string,
  project?: string,
) {
  const targets = panes.filter((p) => p.tab_id === tab);
  if (!targets.length)
    throw new Error("Tab not found. Use --list to see current tab IDs.");
  const assignments = activeAssignments(file, panes).filter(
    (e) => e.tab !== tab,
  );
  if (project !== undefined) {
    const name = displayName(project);
    if (!name) throw new Error("Provide a project name.");
    const terminals = targets.map((p) => {
      if (!p.terminal_id)
        throw new Error("Herdr did not report a terminal ID.");
      return p.terminal_id;
    });
    assignments.push({ tab, terminals, project: name });
  }
  writeState(file, assignments);
}
