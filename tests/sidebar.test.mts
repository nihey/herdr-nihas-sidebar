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
  const result = groupsOf(demo(), false);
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
  const groups = groupsOf(demo(), true);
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
