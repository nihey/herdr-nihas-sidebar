import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demo } from "../src/demo.mts";
import {
  action,
  configure,
  field,
  focusArgs,
  groupsOf,
  tasks,
  type Snapshot,
} from "../src/model.mts";
import { sessionName } from "../src/session.mts";

test("priority stays stable within each project", () => {
  const result = groupsOf(demo(), "all");
  assert.deepEqual(
    result.map(([name]) => name),
    ["Orbit", "Beacon", "Atlas", "Workshop"],
  );
  assert.deepEqual(
    result[0][1].map((t) => t.state[0]),
    ["blocked", "done", "done", "working", "idle", "shell"],
  );
  assert.equal(result[0][1][1].title, "Retry timeouts");
});
test("the filter removes quiet projects and keeps only requests and reviews", () => {
  const groups = groupsOf(demo(), "needs");
  assert.deepEqual(
    groups.map(([label, tasks]) => [label, tasks.length]),
    [
      ["Orbit", 3],
      ["Beacon", 2],
      ["Workshop", 1],
    ],
  );
  assert.equal(demo().filter(action).length, 6);
});
test("empty projects keep their position in All and have no focus targets", () => {
  const { pinned } = configure({
    projects: [
      { name: "Orbit", labels: ["orbit-api"] },
      { name: "Beacon", labels: ["beacon"] },
    ],
  });
  const orbit = demo().find((t) => t.project === "Orbit" && action(t))!;
  const beacon = demo().find((t) => t.project === "Beacon" && action(t))!;
  const all = (items: (typeof orbit)[]) => groupsOf(items, "all", pinned);
  assert.deepEqual(all([]), [
    ["Orbit", []],
    ["Beacon", []],
  ]);
  assert.deepEqual(all([beacon]), [
    ["Orbit", []],
    ["Beacon", [beacon]],
  ]);
  assert.deepEqual(groupsOf([beacon], "needs", pinned), [["Beacon", [beacon]]]);
  assert.deepEqual(groupsOf([], "needs", pinned), []);
  assert.deepEqual(all([beacon, orbit]), [
    ["Orbit", [orbit]],
    ["Beacon", [beacon]],
  ]);
});

test("unmatched groups survive the last pane and sort after pinned groups", () => {
  const projects = new Map([
    ["Orbit", 0],
    ["Zulu", 1],
    ["Atlas", 1],
  ]);
  const lone = { ...demo()[0], project: "Zulu", rank: 1 };
  assert.deepEqual(groupsOf([lone], "all", projects), [
    ["Orbit", []],
    ["Atlas", []],
    ["Zulu", [lone]],
  ]);
  assert.deepEqual(
    groupsOf([], "all", projects).map(([name]) => name),
    ["Orbit", "Atlas", "Zulu"],
  );
});
test("the example config merges exact labels case insensitively", () => {
  const config = configure(
    JSON.parse(readFileSync("config.example.json", "utf8")),
  );
  assert.equal(config.aliases.get("orbit-web"), "Orbit");
  assert.equal(config.aliases.get("orbit-api"), "Orbit");
  assert.throws(() =>
    configure({ projects: [{ name: "One", labels: ["Web", "web"] }] }),
  );
  assert.throws(() => configure({ projects: [{ name: "", labels: [] }] }));
});
test("a title can never become a command or inject terminal control codes", () => {
  const t = demo()[0];
  t.title = "--help; echo test";
  assert.deepEqual(focusArgs(t), ["agent", "focus", t.paneId]);
  const shell = demo().find((t) => t.state[0] === "shell")!;
  assert.deepEqual(focusArgs(shell), ["tab", "focus", shell.tabId]);
  assert.throws(() => focusArgs({ ...shell, tabId: "--help" }));
  const sample: Snapshot = {
    workspaces: [{ workspace_id: "w", number: 3, label: "other" }],
    tabs: [{ tab_id: "t", number: 1, label: "1" }],
    focused_pane_id: "p",
    panes: [
      {
        pane_id: "p",
        workspace_id: "w",
        tab_id: "t",
        agent: "Codex",
        agent_status: "future",
        terminal_title_stripped:
          "\x1b[31m[!] Action Required | Fix\nUI | other\x1b[0m",
      },
    ],
  };
  const [row] = tasks(sample);
  assert.equal(row.state[0], "unknown");
  assert.equal(row.title, "Fix UI");
  assert.equal(row.project, "other");
  assert.equal(row.active, true);
  assert.deepEqual(tasks({ ...sample, tabs: [] }), []);
});
test("terminal cells truncate without splitting an ideograph", () => {
  assert.equal(field("ab日c", 4), "ab… ");
  assert.equal(field("日", 4), "日  ");
});
test("all live commands have an explicit named session", () => {
  assert.equal(sessionName("side-2"), "side-2");
  for (const s of ["", "default", "--version", "a; ls", "a/b"])
    assert.throws(() => sessionName(s));
});
