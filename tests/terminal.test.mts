import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demo } from "../src/demo.mts";
import { addTerminal, projectTarget } from "../src/terminal.mts";
import { setTabGroup, tabGroups } from "../src/tab-groups.mts";
import { machinePool } from "../src/machines.mts";
import type { Snapshot } from "../src/model.mts";

function fixture(t: import("node:test").TestContext) {
  const root = mkdtempSync(join(tmpdir(), "sidebar-add-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "groups.json");
  const source = { ...demo()[0], terminalId: "term-1" };
  const pane = {
    terminal_id: source.terminalId,
    tab_id: source.tabId,
    pane_id: source.paneId,
    workspace_id: "w2",
    cwd: "/projects/Orbit app",
  };
  const fresh = {
    ...pane,
    terminal_id: "term-2",
    tab_id: "new",
    pane_id: "new",
  };
  const snapshot: Snapshot = {
    workspaces: [{ workspace_id: "w2", number: 2, label: "orbit-web" }],
    panes: [pane],
    tabs: [],
    focused_pane_id: source.paneId,
  };
  const calls: string[][] = [];
  const session = {
    file,
    snapshot: () => snapshot,
    group: (name: string) => (name === "orbit-web" ? "Orbit" : name),
    execute: async (args: string[]) => {
      calls.push(args);
      snapshot.panes.push(fresh);
      return { root_pane: fresh };
    },
  };
  return { source, snapshot, calls, session };
}
test("plus uses the active reachable terminal and validates folder, identity and project", async (t) => {
  const { source, snapshot, calls, session } = fixture(t);
  const active = { ...source, active: true };
  assert.equal(projectTarget([source, active]), active);
  assert.equal(projectTarget([{ ...active, offline: true }]), undefined);
  for (const bad of [
    { ...source, offline: true },
    { ...source, terminalId: "other" },
  ])
    await assert.rejects(addTerminal("Orbit", bad, session));
  await assert.rejects(addTerminal("Moved", source, session));
  await addTerminal("Orbit", source, session);
  assert.deepEqual(calls, [
    [
      "tab",
      "create",
      "--workspace",
      "w2",
      "--cwd",
      "/projects/Orbit app",
      "--focus",
    ],
  ]);
  assert.equal(tabGroups(session.file, snapshot.panes).size, 0);
});
test("plus passes alphanumeric Herdr IDs through unchanged and rejects malformed IDs", async (t) => {
  const { source, snapshot, session, calls } = fixture(t);
  const setWorkspace = (id: string) => {
    snapshot.workspaces[0].workspace_id = id;
    snapshot.panes[0].workspace_id = id;
  };
  for (const id of ["w", "--focus", "w2:t1", "w2 extra", "w2\n"]) {
    setWorkspace(id);
    await assert.rejects(addTerminal("Orbit", source, session), /Unavailable/);
  }
  assert.equal(calls.length, 0);
  for (const id of ["wA", "wB7", "wCA"]) {
    setWorkspace(id);
    await addTerminal("Orbit", source, session);
    assert.equal(calls.at(-1)?.[3], id);
  }
});
test("the new tab follows a manual assignment without changing the workspace", async (t) => {
  const { source, snapshot, session } = fixture(t);
  setTabGroup(session.file, snapshot.panes, source.tabId, "Design");
  await addTerminal("Design", source, session);
  assert.equal(tabGroups(session.file, snapshot.panes).get("new"), "Design");
  assert.equal(snapshot.workspaces[0].label, "orbit-web");
});
test("plus on an empty group explicitly creates a workspace", async (t) => {
  const { calls, session } = fixture(t);
  await addTerminal("Web design", undefined, session);
  assert.deepEqual(calls, [
    ["workspace", "create", "--label", "Web design", "--focus"],
  ]);
});
test("creation on a remote never falls back to the local host", async () => {
  const made: string[] = [];
  const pool = machinePool(
    ["Desk", "Studio"].map((label) => ({
      label,
      read: async () => [demo()[0]],
      focus: async () => {},
      create: async () => {
        made.push(label);
      },
    })),
  );
  const [, remote] = await pool.verify();
  await pool.create("Orbit", remote);
  await assert.rejects(pool.create("Orbit", { ...remote, offline: true }));
  await assert.rejects(pool.create("Orbit", { ...remote, machine: "unknown" }));
  await pool.create("Design");
  assert.deepEqual(made, ["Studio", "Desk"]);
});

test("choosing an empty destination checks that machine and never falls back to local", async () => {
  const made: string[] = [];
  let remoteRows: ReturnType<typeof demo> = [];
  let offline = false;
  const pool = machinePool(
    ["Desk", "Studio", "Away"].map((label) => ({
      label,
      read: async () => {
        if (label === "Away" || (label === "Studio" && offline))
          throw new Error("unreachable");
        return label === "Desk" ? demo() : remoteRows;
      },
      focus: async () => {},
      create: async (project, anchor) => {
        made.push([label, project, anchor?.paneId ?? "new"].join("/"));
      },
    })),
  );
  const loaded = Promise.withResolvers<void>();
  let completed = 0;
  pool.poll(() => {
    if (++completed === 3) loaded.resolve();
  });
  await loaded.promise;
  assert.deepEqual(pool.destinations(), [
    { label: "Desk", online: true },
    { label: "Studio", online: true },
    { label: "Away", online: false },
  ]);
  const desk = pool.read()[0];
  await assert.rejects(pool.create("Orbit", desk, "Studio"));
  await assert.rejects(pool.create("Orbit", undefined, "Away"));
  await assert.rejects(pool.create("Orbit", undefined, "Lost"));
  await pool.create("Orbit", undefined, "Studio");
  assert.deepEqual(made, ["Studio/Orbit/new"]);
  remoteRows = [{ ...desk, terminalId: "remote-terminal" }];
  await assert.rejects(pool.create("Orbit", undefined, "Studio"));
  const remote = pool.read().find((t) => t.machine === "Studio")!;
  await pool.create("Orbit", remote, "Studio");
  offline = true;
  await assert.rejects(pool.create("New", undefined, "Studio"));
  assert.deepEqual(made, ["Studio/Orbit/new", "Studio/Orbit/" + remote.paneId]);
});
