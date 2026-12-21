import { matchesView, type View } from "./views.mts";
import { favoriteId, type FavoritePane } from "./favorites.mts";
import { stripVTControlCharacters } from "node:util";
import type { TabPane } from "./tab-groups.mts";

const white = "eeffff",
  faint = "b6cbd7",
  sky = "89d3ff",
  mint = "a2ded0",
  gold = "f7ca18",
  coral = "ffa99f",
  lilac = "c2baff";
const colors = [gold, mint, lilac, sky, "ffbf88"];
export const states = [
  ["blocked", "Needs input", "×", coral],
  ["done", "Review", "✓", mint],
  ["working", "Working", "◐", gold],
  ["idle", "Idle", "○", faint],
  ["unknown", "Unknown", "?", lilac],
  ["shell", "No agent", "·", faint],
] as const;

export type Snapshot = {
  focused_pane_id: string;
  workspaces: { workspace_id: string; number: number; label: string }[];
  panes: (TabPane &
    FavoritePane & {
      workspace_id: string;
      agent_status?: string | null;
      terminal_title_stripped?: string | null;
    })[];
  tabs: { tab_id: string; number: number; label?: string | null }[];
};

function clean(value: string) {
  return stripVTControlCharacters(value)
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function label(value: unknown) {
  if (typeof value !== "string" || !clean(value))
    throw new Error("Expected a non-empty project or workspace name");
  return clean(value);
}
export function configure(value: unknown = { projects: [] }) {
  if (
    !value ||
    typeof value !== "object" ||
    !("projects" in value) ||
    !Array.isArray(value.projects)
  )
    throw new Error("Config requires a projects array");
  const aliases = new Map<string, string>();
  const pinned = new Map<string, number>();
  for (const project of value.projects) {
    const name = label(project?.name);
    if (pinned.has(name)) throw new Error("Repeated project name: " + name);
    pinned.set(name, pinned.size);
    if (!Array.isArray(project.labels))
      throw new Error("Expected labels for " + name);
    for (const raw of project.labels) {
      const key = label(raw).toLowerCase();
      if (aliases.has(key)) throw new Error("Repeated workspace label: " + key);
      aliases.set(key, name);
    }
  }
  const limits = "limits" in value ? value.limits : false;
  if (typeof limits !== "boolean")
    throw new Error("Expected limits to be true or false");
  const localLabel = "localLabel" in value ? value.localLabel : "Local";
  const machines = "machines" in value ? value.machines : [];
  if (!Array.isArray(machines)) throw new Error("Expected a machines array");
  const labels = new Set<string>();
  for (const name of [localLabel, ...machines]) {
    if (
      typeof name !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_. -]{0,11}$/.test(name) ||
      name !== name.trim()
    )
      throw new Error(
        "Use a short machine label (1–12 letters, numbers, spaces, dots, _ or -).",
      );
    if (labels.has(name.toLowerCase()))
      throw new Error("Repeated machine label: " + name);
    labels.add(name.toLowerCase());
  }
  return {
    limits,
    aliases,
    pinned,
    localLabel: localLabel as string,
    machines: machines as string[],
  };
}

export function tasks(
  snapshot: Snapshot,
  config = configure(),
  assignments: ReadonlyMap<string, string> = new Map(),
  remote?: { id: string; session: string },
) {
  const spaces = new Map(snapshot.workspaces.map((w) => [w.workspace_id, w]));
  const tabs = new Map(snapshot.tabs.map((t) => [t.tab_id, t]));
  return snapshot.panes
    .flatMap((p) => {
      const w = spaces.get(p.workspace_id);
      const tab = tabs.get(p.tab_id);
      if (!w || !tab) return [];
      const label = clean(w.label || "") || "Workspace " + w.number;
      const project =
        assignments.get(p.tab_id) ??
        config.aliases.get(label.toLowerCase()) ??
        label;
      const state = p.agent
        ? (states.find((s) => s[0] === p.agent_status && s[0] !== "shell") ??
          states[4])
        : states[5];
      const raw = clean(p.terminal_title_stripped || "").replace(
        /^\[\s*!\s*\]\s*Action Required\s*\|\s*/i,
        "",
      );
      const title = raw.endsWith(" | " + label)
        ? raw.slice(0, -label.length - 3)
        : raw;
      const tabName = clean(tab.label || "");
      const ref = String(w.number) + (tab.number > 1 ? "." + tab.number : "");
      const rank = config.pinned.get(project);
      return [
        {
          paneId: p.pane_id,
          favoriteId: favoriteId(p, remote),
          terminalId: p.terminal_id,
          tabId: p.tab_id,
          active: p.pane_id === snapshot.focused_pane_id,
          project,
          label,
          ref,
          state,
          agent: clean(p.agent || ""),
          title:
            (p.agent && title) ||
            (!/^\d+$/.test(tabName) && tabName) ||
            (p.agent ? "Untitled task" : "Terminal " + ref),
          color: rank === undefined ? sky : colors[rank % colors.length],
          rank: rank ?? config.pinned.size,
        },
      ];
    })
    .sort((a, b) => states.indexOf(a.state) - states.indexOf(b.state));
}
export type Task = ReturnType<typeof tasks>[number] & {
  machine?: string;
  offline?: boolean;
  starred?: boolean;
};
export function taskKey(t: Task) {
  return JSON.stringify([t.machine, t.paneId, t.terminalId]);
}
export function action(task: Task) {
  return matchesView(task, "needs");
}
export function groupsOf(
  items: Task[],
  view: View,
  projects: ReadonlyMap<string, number> = new Map(),
) {
  const groups = Map.groupBy(
    items.filter((t) => matchesView(t, view)),
    (t) => t.project,
  );
  if (view === "all") {
    for (const name of projects.keys())
      if (!groups.has(name)) groups.set(name, []);
  }
  const rank = (name: string, rows: Task[]) =>
    projects.get(name) ?? rows[0]?.rank ?? projects.size;
  return [...groups].sort(
    ([a, left], [b, right]) =>
      rank(a, left) - rank(b, right) || a.localeCompare(b),
  );
}
export function focusArgs(t: Task) {
  const shell = t.state[0] === "shell";
  const id = shell ? t.tabId : t.paneId;
  if (typeof id !== "string" || !id || id.startsWith("-"))
    throw new Error("Missing focus target");
  return [shell ? "tab" : "agent", "focus", id];
}
function rgb(hex: string) {
  return hex
    .match(/../g)!
    .map((c) => parseInt(c, 16))
    .join(";");
}
export function ink(text: string, color = white, bold = false, bg = "243748") {
  return `\x1b[0;${bold ? "1;" : ""}38;2;${rgb(color)};48;2;${rgb(bg)}m${text}`;
}
export function field(text: string, width: number) {
  // Leave room for double-width title characters on a monospace terminal.
  let s = "",
    used = 0,
    clipped = "";
  for (const ch of text.normalize()) {
    const n =
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Emoji_Presentation}]/u.test(
        ch,
      )
        ? 2
        : 1;
    if (used + n > width) return clipped;
    s += ch;
    used += n;
    if (used < width) clipped = s + "…" + " ".repeat(width - used - 1);
  }
  return s + " ".repeat(width - used);
}
