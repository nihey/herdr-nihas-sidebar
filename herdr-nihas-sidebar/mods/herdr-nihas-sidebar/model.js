// @ts-check
// Plain ES modules are shared by the Herdr App runtime and the offline tests.
/** @typedef {{id:string,name:string,named:boolean,active:boolean}} Tab */
/** @typedef {{id:string,name:string,machine:string|null,active:boolean,tabs:Tab[]}} Space */
/** @typedef {{pane:string,terminal:string|null,tab:string,name:string|null,title:string,cwd:string|null,focused:boolean,status:string|null,program?:{name:string}}} Pane */
/** @typedef {{name:string|null,layout:string}} Machine */
/** @typedef {{name:string,labels:string[]}} Rule */
/** @typedef {{space:Space,tab:Tab,pane:Pane,state:string,title:string}} Task */
/** @typedef {{name:string,rows:Task[],target?:Space}} Group */

const priority = ["blocked", "done", "working", "idle", "shell", "offline"];

/** @param {string} state @param {string} filter */
export function matches(state, filter) {
  return (
    filter === "all" ||
    (filter === "running"
      ? state === "working"
      : state === "blocked" || state === "done")
  );
}

/** @param {Space[]} spaces @param {Pane[]} panes @param {Machine[]} machines @param {Rule[]} rules */
export function projects(spaces, panes, machines, rules = []) {
  const available = new Set(
    machines.filter((m) => m.layout === "ready").map((m) => m.name),
  );
  const labels = new Map();
  for (const rule of rules) {
    for (const label of rule.labels) labels.set(label, rule.name);
  }
  /** @type {Map<string,Group>} */
  const groups = new Map();
  /** @type {Map<string,Pane[]>} */
  const tabs = new Map();
  for (const p of panes) {
    if (!p.terminal) continue;
    const list = tabs.get(p.tab) ?? [];
    list.push(p);
    tabs.set(p.tab, list);
  }
  // Herdr provides machine-qualified IDs. Never drop the machine prefix.
  for (const space of spaces) {
    const name = labels.get(space.name) ?? space.name;
    /** @type {Group} */
    const group = groups.get(name) ?? { name, rows: [] };
    groups.set(name, group);
    const ready = available.has(space.machine);
    if (ready && (!group.target || space.active)) group.target = space;
    for (const tab of space.tabs) {
      for (const pane of tabs.get(tab.id) ?? []) {
        const title =
          pane.name ||
          (tab.named && tab.name) ||
          (pane.title !== pane.terminal && pane.title) ||
          pane.program?.name ||
          "Terminal";
        const state = ready ? (pane.status ?? "shell") : "offline";
        group.rows.push({ space, tab, pane, state, title });
      }
    }
  }
  for (const group of groups.values()) {
    group.rows.sort(
      (a, b) => priority.indexOf(a.state) - priority.indexOf(b.state),
    );
  }
  return [...groups.values()];
}

/** Revalidate what the button advertised. Never silently retarget another host.
 * @param {Group} before @param {Group[]} latest */
export function newTab(before, latest) {
  const group = latest.find((g) => g.name === before.name);
  const target = group?.target;
  if (
    !group ||
    !target ||
    target.id !== before.target?.id ||
    target.machine !== before.target.machine
  )
    return null;
  const source = before.rows.find(
    (r) => r.space.id === target.id && r.pane.focused,
  );
  if (!source) return { space: target.id };
  const row = group.rows.find(
    (r) =>
      r.space.id === target.id &&
      r.pane.pane === source.pane.pane &&
      r.pane.terminal === source.pane.terminal &&
      r.pane.focused,
  );
  if (!row) return null;
  return row.pane.cwd
    ? { space: target.id, folder: row.pane.cwd }
    : { space: target.id };
}
