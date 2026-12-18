import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
import {
  clientArgs,
  machinePool,
  resolveProfiles,
  savedMachines,
  type Machine,
} from "../src/machines.mts";
import {
  action,
  configure,
  groupsOf,
  taskKey,
  tasks,
  type Task,
} from "../src/model.mts";
import { sessionFile } from "../src/session.mts";

const profile = {
  id: "a".repeat(32),
  label: "Studio",
  target: "studio-host",
  session: "work",
  enabled: true,
};
const config = configure({
  projects: [{ name: "Orbit", labels: ["orbit-api", "orbit-web"] }],
  localLabel: "Desk",
  machines: ["Studio"],
});

function row(label: string, status = "blocked", terminal = "original") {
  return tasks(
    {
      workspaces: [{ workspace_id: "w1", label, number: 1 }],
      tabs: [{ tab_id: "w1:t1", number: 1 }],
      focused_pane_id: "w1:p1",
      panes: [
        {
          workspace_id: "w1",
          pane_id: "w1:p1",
          tab_id: "w1:t1",
          terminal_id: terminal,
          agent: "Codex",
          agent_status: status,
        },
      ],
    },
    config,
  )[0];
}

test("local-only setup skips profile lookup and keeps the original UI", async () => {
  assert.deepEqual(savedMachines("unused", configure().machines), []);
  const pool = machinePool([
    {
      label: "Desk",
      read: async () => [row("orbit-web")],
      focus: async () => {},
    },
  ]);
  const [local] = await pool.verify();
  assert.equal(local.machine, undefined);
  assert.equal(pool.status(), "");
  await pool.focus(local);
  assert.deepEqual(clientArgs("herdr", "work").slice(2), [
    "herdr",
    "--session",
    "work",
  ]);
});

test("only distinct, enabled profiles with named sessions can be used", () => {
  for (const machines of [
    ["desk"],
    ["Studio", "studio"],
    [""],
    ["-a"],
    ["Studio\x1b"],
    [{}],
    "studio",
  ])
    assert.throws(() =>
      configure({ projects: [], localLabel: "Desk", machines }),
    );
  for (const profiles of [
    [],
    [profile, profile],
    [{ ...profile, enabled: false }],
    [{ ...profile, target: "--help" }],
    [{ ...profile, id: "../other" }],
    [{ ...profile, session: "default" }],
    [{ ...profile, session: undefined }],
  ]) {
    assert.throws(() => resolveProfiles(config.machines, profiles));
  }
  const [remote] = resolveProfiles(config.machines, [
    { ...profile, label: "Other", enabled: false },
    profile,
  ]);
  assert.equal(remote.label, "Studio");
  assert.notEqual(sessionFile("desk"), sessionFile("desk", remote));
  assert.notEqual(sessionFile("desk", remote), sessionFile("other", remote));
  assert.notEqual(
    sessionFile("desk", remote),
    sessionFile("desk", { ...remote, session: "jobs" }),
  );
  assert.doesNotMatch(sessionFile("desk", remote), /studio-host/);
});

test("Herdr's native remote client owns image paste", () => {
  assert.deepEqual(clientArgs("herdr", "desk", profile).slice(2), [
    "herdr",
    "--remote",
    "studio-host",
    "--session",
    "work",
  ]);
  assert.match(
    readFileSync("herdr.toml", "utf8"),
    /\[keys\]\s+remote_image_paste = "ctrl\+v"/,
  );
  assert.doesNotMatch(
    readFileSync("tmux.conf", "utf8"),
    /^bind-key.*\bC-v\b/im,
  );
});

function pair(read: Machine["read"]) {
  const focused: string[] = [];
  const machines = [
    { label: "Desk", read: async () => [row("orbit-web", "working")] },
    { label: "Studio", read },
  ].map((machine) => ({
    ...machine,
    focus: async (task: Task) => {
      focused.push(machine.label + "/" + task.tabId);
    },
  }));
  return { pool: machinePool(machines), focused };
}

test("identical pane IDs merge under one project, sort by urgency and focus on the owning host", async () => {
  const { pool, focused } = pair(async () => [row("orbit-api")]);
  const items = await pool.verify();
  assert.deepEqual(
    groupsOf(items, "all").map(([name, rows]) => [
      name,
      rows.map((t) => t.machine),
    ]),
    [["Orbit", ["Studio", "Desk"]]],
  );
  const [remote, local] = items;
  assert.equal(remote.paneId, local.paneId);
  assert.notEqual(taskKey(remote), taskKey(local));
  assert.equal(local.active, true);
  assert.equal(remote.active, false);
  await pool.focus(remote);
  assert.deepEqual(
    pool.read().map((t) => t.active),
    [true, false],
  );
  await pool.focus(local);
  assert.deepEqual(focused, ["Studio/w1:t1", "Desk/w1:t1"]);
  await assert.rejects(pool.focus({ ...remote, machine: undefined }));
});

test("a slow machine cannot delay local reads and never has two polls in flight", async () => {
  const paused = Promise.withResolvers<Task[]>();
  let count = 0;
  const { pool } = pair(() => {
    count++;
    return paused.promise;
  });
  const notify = () => {};
  pool.poll(notify);
  await setImmediate();
  assert.match(pool.status(), /Studio connecting/);
  assert.deepEqual(
    pool.read().map((t) => t.machine),
    ["Desk"],
  );
  pool.poll(notify);
  assert.equal(count, 1);
  paused.resolve([row("orbit-api")]);
  await setImmediate();
  assert.match(pool.status(), /2 machines online/);
  assert.equal(pool.read().length, 2);
});

test("offline rows stay visible, cannot receive focus or count as urgent, and recover on refresh", async () => {
  let online = true;
  const { pool, focused } = pair(async () => {
    if (!online) throw new Error("unreachable");
    return [row("orbit-api")];
  });
  const [remote] = await pool.verify();
  await pool.focus(remote);
  online = false;
  await assert.rejects(pool.verify(), /Cannot verify/);
  assert.match(pool.status(), /Studio offline/);
  const [local, stale] = pool.read();
  assert.equal(stale.offline, true);
  assert.equal(stale.active, false);
  assert.equal(action(stale), false);
  assert.equal(groupsOf(pool.read(), "needs").length, 0);
  await assert.rejects(pool.focus(remote));
  await assert.rejects(pool.focus(stale));
  await pool.focus(local);
  assert.deepEqual(focused, ["Studio/w1:t1", "Desk/w1:t1"]);
  online = true;
  pool.poll(() => {});
  await setImmediate();
  assert.equal(pool.read().filter(action).length, 1);
  await assert.rejects(pool.focus(stale));
});

test("a stale click cannot focus a replacement with recycled pane and tab IDs", async () => {
  let terminal = "one";
  const { pool, focused } = pair(async () => [
    row("orbit-api", "done", terminal),
  ]);
  const [task] = await pool.verify();
  terminal = "two";
  await assert.rejects(pool.focus(task));
  assert.deepEqual(focused, []);
});

test("confirmation verifies all hosts after an older in-flight poll", async () => {
  const paused = Promise.withResolvers<Task[]>();
  let calls = 0;
  const { pool } = pair(async () =>
    ++calls === 1 ? paused.promise : [row("orbit-api")],
  );
  pool.poll(() => {});
  const result = pool.verify();
  paused.resolve([]);
  assert.equal((await result).length, 2);
  assert.equal(calls, 2);
});

test("the client has its own profile store on startup and after a switch", () => {
  const local = clientArgs("herdr", "work");
  assert.equal(local[0], "env");
  assert.match(local[1], /^XDG_STATE_HOME=.+\/herdr-sidebar\/client$/);
  assert.equal(clientArgs("herdr", "work", profile)[1], local[1]);
});
