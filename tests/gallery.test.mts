import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  projects,
  matches,
  newTab,
  type Pane,
  type Space,
} from "../herdr-nihas-sidebar/mods/herdr-nihas-sidebar/model.js";

const machines = [
  { name: null, layout: "ready" },
  { name: "Studio", layout: "ready" },
];
function space(name: string, remote = false): Space {
  const prefix = remote ? "Studio/" : "";
  return {
    name,
    id: prefix + "s1",
    machine: remote ? "Studio" : null,
    active: remote,
    tabs: [{ id: prefix + "a", name: "1", named: false, active: true }],
  };
}
function pane(id: string, status: string | null, remote = false): Pane {
  const prefix = remote ? "Studio/" : "";
  return {
    pane: prefix + "p" + id,
    terminal: prefix + "t" + id,
    tab: prefix + "a",
    title: "Task " + id,
    name: null,
    focused: remote,
    cwd: "/work/demo",
    status,
  };
}

test("the desktop layout is self-contained and opt-in", () => {
  const root = new URL("../herdr-nihas-sidebar/", import.meta.url);
  const file = (name: string) => readFileSync(new URL(name, root));
  const layout = JSON.parse(
    file("layouts/herdr-nihas-sidebar.json").toString(),
  );
  assert.equal(layout.title, "Herdr Nihas Sidebar");
  assert.ok(file(layout.preview).length > 0);
  const sidebar = layout.children.find(
    (c: { id: string }) => c.id === "sidebar",
  );
  const mod = sidebar.children.find((c: { id: string }) => c.id === "projects")
    .content.mod;
  assert.equal(
    JSON.parse(file("mods/" + mod + "/mod.json").toString()).place,
    "none",
  );
  assert.match(file("mods/" + mod + "/main.js").toString(), /extends View/);
  assert.match(file("RECIPE.md").toString(), /^# Herdr Nihas Sidebar\n/);
  assert.equal(
    file("preview.png").subarray(0, 8).toString("hex"),
    "89504e470d0a1a0a",
  );
});

test("group equally named spaces across machines without merging pane IDs", () => {
  const [g] = projects(
    [space("Orbit"), space("Orbit", true)],
    [pane("1", "idle"), pane("1", "working", true)],
    machines,
  );
  assert.deepEqual(
    g.rows.map((r) => r.pane.terminal),
    ["Studio/t1", "t1"],
  );
  assert.equal(g.rows[0].space.machine, "Studio");
  assert.deepEqual(newTab(g, [g]), {
    space: "Studio/s1",
    folder: "/work/demo",
  });
});

test("aliases keep source space names and follow the active space", () => {
  const spaces = [space("orbit-web"), space("orbit-api", true)];
  const panes = [pane("1", "blocked"), pane("1", "idle", true)];
  const groups = projects(spaces, panes, machines, [
    { name: "Orbit", labels: ["orbit-web", "orbit-api"] },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].name, "Orbit");
  assert.equal(groups[0].rows[0].space.name, "orbit-web");
  assert.equal(groups[0].target?.name, "orbit-api");
  assert.equal(projects(spaces, panes, machines).length, 2);
});

test("rank split terminals by urgency, exclude mod panes and keep shells out of agent filters", () => {
  const s = space("Orbit");
  s.tabs[0].named = true;
  s.tabs[0].name = "Build";
  const panes = [
    pane("1", null),
    pane("2", "idle"),
    pane("3", "working"),
    pane("4", "done"),
    { ...pane("5", "blocked"), name: "Migration" },
    { ...pane("6", null), terminal: null },
  ];
  const [{ rows }] = projects([s], panes, machines);
  assert.deepEqual(
    rows.map((r) => r.state),
    ["blocked", "done", "working", "idle", "shell"],
  );
  assert.deepEqual(
    rows.filter((r) => matches(r.state, "attention")).map((r) => r.title),
    ["Migration", "Build"],
  );
  assert.deepEqual(
    rows.filter((r) => matches(r.state, "running")).map((r) => r.pane.pane),
    ["p3"],
  );
  assert.equal(rows.filter((r) => matches(r.state, "all")).length, 5);
});

test("refresh the launch target and never redirect a stale click or count unavailable jobs", () => {
  const spaces = [space("Orbit"), space("Orbit", true)];
  const panes = [pane("1", null), pane("1", "working", true)];
  const [before] = projects(spaces, panes, machines);
  for (const layout of ["loading", "unavailable"]) {
    const after = projects(spaces, panes, [
      machines[0],
      { name: "Studio", layout },
    ]);
    assert.ok(!after[0].rows.some((r) => matches(r.state, "running")));
    assert.equal(newTab(before, after), null);
    assert.deepEqual(newTab(after[0], after), { space: "s1" });
  }
  assert.equal(newTab(before, projects(spaces, panes, [])), null);
  assert.equal(newTab(before, []), null);
  const changed = { ...panes[1], cwd: "/work/new" };
  assert.deepEqual(newTab(before, projects(spaces, [changed], machines)), {
    space: "Studio/s1",
    folder: "/work/new",
  });
  assert.equal(
    newTab(
      before,
      projects(spaces, [{ ...changed, terminal: "Studio/replaced" }], machines),
    ),
    null,
  );
});
