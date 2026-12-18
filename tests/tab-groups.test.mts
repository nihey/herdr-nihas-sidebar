import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, join } from "node:path";
import { groupCommand } from "../src/group-command.mts";
import { configure, tasks, type Snapshot } from "../src/model.mts";
import { directoryProject, tabGroups } from "../src/tab-groups.mts";

function fixture(t: import("node:test").TestContext) {
  const root = mkdtempSync(join(tmpdir(), "sidebar-group-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "tab-groups.json");
  const config = configure({
    projects: [
      { name: "Beacon", labels: ["beacon-cli"] },
      { name: "Orbit", labels: ["orbit-api", "orbit-web"] },
    ],
  });
  const snapshot: Snapshot = {
    focused_pane_id: "p2",
    workspaces: [{ workspace_id: "w", number: 1, label: "beacon-cli" }],
    tabs: [
      { tab_id: "a", number: 1, label: "one" },
      { tab_id: "b", number: 2, label: "two" },
    ],
    panes: ["orbit-web", "beacon-cli", "orbit-api"].map((repo, i) => ({
      workspace_id: "w",
      pane_id: "p" + (i + 1),
      tab_id: i === 1 ? "b" : "a",
      terminal_id: "term" + i,
      cwd: join(root, repo, "src"),
      terminal_title_stripped: "sensitive",
      agent: "Example",
    })),
  };
  const match = (part: string) => config.aliases.get(part.toLowerCase());
  const panes = snapshot.panes;
  const run = (...args: string[]) =>
    groupCommand(
      "group",
      () => ({
        file,
        match,
        tasks: tasks(snapshot, config),
        panes,
        current: "a",
      }),
      args,
    );
  const view = () => tasks(snapshot, config, tabGroups(file, panes));
  return { file, run, view, snapshot, panes };
}

test("auto groups all panes of only the requested tab without changing focus, labels or order", (t) => {
  const { file, run, view, snapshot } = fixture(t);
  const before = structuredClone(snapshot);
  assert.match(run("--list"), /a\tBeacon\tOrbit/);
  assert.match(run("--dry-run"), /Preview +a → Orbit/);
  assert.equal(existsSync(file), false);
  assert.match(run(), /^a → Orbit/);
  assert.deepEqual(snapshot, before);
  assert.deepEqual(
    view().map((t) => [t.project, t.active]),
    [
      ["Orbit", false],
      ["Beacon", true],
      ["Orbit", false],
    ],
  );
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.doesNotMatch(
    readFileSync(file, "utf8"),
    /sensitive|orbit-api|orbit-web|src/,
  );
  snapshot.workspaces[0].label = "Another name";
  snapshot.tabs[0].label = "Renamed tab";
  assert.equal(view()[0].project, "Orbit");
  run("--tab", "a", "--reset");
  assert.equal(view()[0].project, "Another name");
});

test("split tabs must agree, unknown paths fail safely and explicit groups can be reset", (t) => {
  const { run, panes, view, file } = fixture(t);
  panes[2].cwd = panes[1].cwd;
  assert.throws(() => run("a"), /single directory match/);
  panes[2].cwd = null;
  assert.throws(() => run("a"), /single directory match/);
  assert.throws(() => run("missing"), /Tab not found/);
  assert.throws(() => run("a", "--tab", "b"), /Conflicting/);
  assert.throws(() => run("--reset", "--project", "New"), /Conflicting/);
  assert.equal(existsSync(file), false);
  run("a", "--project", "Studio Team");
  run("b", "--project", "Studio Team");
  assert.deepEqual(
    view().map((t) => t.project),
    Array(3).fill("Studio Team"),
  );
  run("b", "--reset");
  assert.equal(view()[1].project, "Beacon");
  assert.equal(view()[2].project, "Studio Team");
  for (const p of panes) p.terminal_id = "replacement-" + p.terminal_id;
  assert.equal(view()[0].project, "Beacon");
});

test("closest ancestor wins, excluding the user's home directory", () => {
  const pane = {
    tab_id: "a",
    pane_id: "p",
    foreground_cwd: join(homedir(), "web", "api", "src"),
  };
  const match = (s: string) =>
    ["web", "api", basename(homedir())].includes(s) ? s : undefined;
  assert.equal(directoryProject([pane], match), "api");
  assert.equal(
    directoryProject([{ ...pane, cwd: join(homedir(), "unknown") }], match),
    undefined,
  );
  assert.equal(
    directoryProject([{ ...pane, cwd: "relative/api" }], match),
    undefined,
  );
});

test("invalid state leaves the sidebar usable and a write cannot overwrite it", (t) => {
  const { file, view, run } = fixture(t);
  writeFileSync(file, "bad");
  assert.equal(view().length, 3);
  assert.throws(() => run("a"));
  assert.equal(readFileSync(file, "utf8"), "bad");
});
