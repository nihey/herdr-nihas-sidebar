import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { type TestContext } from "node:test";
import { stripVTControlCharacters } from "node:util";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { states, tasks, type Snapshot } from "../src/model.mts";
import { demo } from "../src/demo.mts";
import { sidebar } from "../src/sidebar.mts";

function terminal(t: TestContext) {
  const stdin = Object.assign(new EventEmitter(), {
    isTTY: true,
    setRawMode() {},
    setEncoding() {},
    pause() {},
  });
  const frames: string[] = [];
  const stdout = Object.assign(new EventEmitter(), {
    isTTY: true,
    columns: 44,
    rows: 24,
    write(text: string) {
      frames.push(text);
    },
  });
  t.mock.getter(process, "stdin", () => stdin);
  t.mock.getter(process, "stdout", () => stdout);
  const send = (s: string) => stdin.emit("data", s);
  const mouse = (x: number, y: number, code = 35) => `\x1b[<${code};${x};${y}M`;
  const frame = () => frames.at(-1)!;
  return { stdout, frames, send, mouse, frame };
}

test("hover shows the project shortcut without selecting, creating or cancelling", async (t) => {
  const { stdout, frames, send, mouse, frame } = terminal(t);
  const hint = "New terminal [+]";
  const created: string[] = [];
  const items = demo();
  sidebar(
    {
      read: () => items,
      focus: () => assert.fail("Unexpected focus change"),
      create: (project) => {
        created.push(project);
      },
      pinned: new Map([["Empty", -1]]),
    },
    false,
  );
  try {
    assert.ok(frames[0].includes("\x1b[?1003h"));
    // Empty and Orbit both have five letters, so the plus is in cell 14.
    send("j");
    send(mouse(14, 5));
    assert.ok(frame().includes(hint));
    const count = frames.length;
    send(mouse(13, 5) + mouse(15, 5));
    assert.equal(frames.length, count);
    send(mouse(16, 5));
    assert.ok(!frame().includes(hint));
    send(mouse(14, 5, 32));
    assert.ok(!frame().includes(hint));
    send(mouse(14, 5));
    send("\x1b[3~");
    assert.ok(frame().includes("Remove Empty?"));
    send(mouse(14, 4) + "\x1b[<0;14;4m");
    for (const byte of mouse(14, 5)) send(byte);
    assert.ok(frame().includes("Remove Empty?"));
    assert.ok(!frame().includes(hint));
    send("n");
    stdout.columns = 30;
    stdout.emit("resize");
    send(mouse(14, 5));
    assert.ok(frame().includes(hint));
    items.forEach((item) => {
      item.offline = true;
    });
    stdout.emit("resize");
    send(mouse(14, 5));
    assert.ok(!frame().includes(hint));
    assert.deepEqual(created, []);
    send(mouse(14, 4) + mouse(14, 4, 0) + "\x1b[<0;14;4m");
    assert.deepEqual(created, ["Empty"]);
  } finally {
    // Let the create action finish before quitting the sidebar.
    await Promise.resolve();
    send("\x03");
  }
  assert.ok(frame().includes("\x1b[?1003l"));
});

for (const width of [32, 44]) {
  test(`clicking + in Needs you reveals one terminal below the review at ${width} columns`, async (t) => {
    const { stdout, send, mouse, frame } = terminal(t);
    stdout.columns = width;
    const review = demo().find((task) => task.title === "Retry timeouts")!;
    const items = [review];
    const text = () => stripVTControlCharacters(frame());
    sidebar(
      {
        read: () => items,
        focus: () => assert.fail("The click should only create a terminal"),
        create(project, anchor) {
          assert.equal(anchor, review);
          items.push({
            ...review,
            project,
            paneId: "new-pane",
            tabId: "new-tab",
            state: states[5],
            title: "New shell",
            agent: "",
            active: true,
          });
        },
      },
      false,
    );
    try {
      send("f");
      assert.ok(text().includes("Orbit (1/1) +"));
      // Hover, press and release on the visible + after the filtered count.
      send(mouse(16, 4));
      send(mouse(16, 4, 0) + "\x1b[<0;16;4m");
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.equal(items.length, 2);
      assert.match(text(), /Orbit \(2\) \+.*Retry timeouts.*New shell/);
    } finally {
      send("\x03");
    }
  });
}

test("showing the quota panel asks for fresh readings and hidden panels do not poll", (t) => {
  const { send, stdout, frame } = terminal(t);
  const requests: boolean[] = [];
  sidebar(
    {
      read: () => [],
      focus: () => assert.fail("Unexpected focus change"),
      limits: (_notify, manual) => {
        requests.push(manual);
        return { Codex: { "7d": { left: manual ? 0.56 : 0.76 } } };
      },
    },
    false,
  );
  try {
    send("r");
    assert.deepEqual(requests, []);
    send("u");
    assert.match(stripVTControlCharacters(frame()), /56%/);
    send("r");
    send("u");
    send("r");
    stdout.rows = 15;
    send("u");
    send("r");
    assert.deepEqual(requests, [true, true]);
    stdout.rows = 24;
    stdout.emit("resize");
    assert.deepEqual(requests, [true, true, true]);
  } finally {
    send("\x03");
  }
});

test("clicking a star and using s update the filter without opening a task", async (t) => {
  const { send, mouse, frame, stdout } = terminal(t);
  const items = demo();
  const text = () => stripVTControlCharacters(frame());
  const focused: string[] = [];
  sidebar(
    {
      read: () => items,
      focus: (task) => {
        focused.push(task.title);
      },
    },
    true,
  );
  try {
    assert.match(text(), /☆ × Choose a migration/);
    send(mouse(2, 5));
    assert.match(text(), /Star session \[s\]/);
    send(mouse(2, 5, 0) + "\x1b[<0;2;5m");
    assert.match(text(), /★ × Choose a migration/);
    send("r");
    assert.match(text(), /★ 1/);
    stdout.columns = 30;
    stdout.emit("resize");
    const starTab = text().slice(30, 60).indexOf("★");
    assert.ok(starTab >= 0);
    send(mouse(starTab + 1, 2, 0));
    assert.match(text(), /Orbit \(1\/6\)/);
    assert.doesNotMatch(text(), /Account menu/);
    send("jjs");
    assert.match(text(), /No starred sessions/);
    send("S");
    send("s"); // The active task when nothing is selected.
    send("Sd");
    assert.match(text(), /★ ◐ Account menu/);
    assert.deepEqual(focused, []);
    send(mouse(6, 5, 0));
    await Promise.resolve();
    assert.deepEqual(focused, ["Account menu"]);
  } finally {
    send("\x03");
  }
});

test("star actions ignore stale rows and project headers", (t) => {
  const { send, mouse, frame } = terminal(t);
  const items = demo();
  items[0].offline = true;
  sidebar(
    { read: () => items, focus: () => assert.fail("unexpected focus") },
    true,
  );
  try {
    send("js");
    send(mouse(2, 5, 0));
    send("S");
    assert.match(stripVTControlCharacters(frame()), /No starred sessions/);
  } finally {
    send("\x03");
  }
});

function preferences(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "sidebar-stars-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return join(root, "favorites.json");
}

function chat(
  id: string,
  terminal: string,
  remote?: { id: string; session: string },
) {
  const snapshot: Snapshot = {
    focused_pane_id: "p",
    workspaces: [{ workspace_id: "w", label: "Orbit", number: 1 }],
    tabs: [{ tab_id: "t", number: 1 }],
    panes: [
      {
        pane_id: "p",
        tab_id: "t",
        workspace_id: "w",
        terminal_id: terminal,
        agent: "codex",
        agent_status: "idle",
        agent_session: id
          ? { kind: "id", value: id, agent: "codex" }
          : undefined,
        terminal_title_stripped: "Private task",
        cwd: "/private",
      },
    ],
  };
  return tasks(snapshot, undefined, undefined, remote)[0];
}

test("stars follow resumed chats and isolate profile, remote session and replacement IDs", (t) => {
  const { send, frame } = terminal(t);
  const favoritesFile = preferences(t);
  const profile = { id: "a".repeat(32), session: "work" };
  const source = {
    read: () => [chat("chat-A", "term-A", profile)],
    favoritesFile,
    focus: () => assert.fail("unexpected focus"),
  };
  sidebar(source, false);
  try {
    assert.equal(existsSync(favoritesFile), false);
    send("s");
    assert.match(stripVTControlCharacters(frame()), /★ 1/);
    assert.doesNotMatch(
      readFileSync(favoritesFile, "utf8"),
      /Private|private|chat-A|term-A|Orbit/,
    );
  } finally {
    send("\x03");
  }
  const check = (row: ReturnType<typeof chat>, expected: number) => {
    sidebar({ ...source, read: () => [row] }, false);
    try {
      assert.ok(stripVTControlCharacters(frame()).includes("★ " + expected));
    } finally {
      send("\x03");
    }
  };
  check(chat("chat-A", "term-B", profile), 1);
  check(chat("chat-B", "term-A", profile), 0);
  check(chat("chat-A", "term-A"), 0);
  check(chat("chat-A", "term-A", { ...profile, session: "other" }), 0);
  check(chat("chat-A", "term-A", { ...profile, id: "b".repeat(32) }), 0);
});

test("without a conversation ID favorites require the same terminal and can be removed", (t) => {
  const { send, frame } = terminal(t);
  const favoritesFile = preferences(t);
  let row = chat("", "terminal-a");
  sidebar({ read: () => [row], favoritesFile, focus: () => {} }, false);
  try {
    send("s");
    assert.match(stripVTControlCharacters(frame()), /★ 1/);
    row = chat("", "terminal-b");
    send("r");
    assert.match(stripVTControlCharacters(frame()), /★ 0/);
    row = chat("", "terminal-a");
    send("rsr");
    assert.deepEqual(JSON.parse(readFileSync(favoritesFile, "utf8")), []);
  } finally {
    send("\x03");
  }
});

test("damaged favorites never hide tasks or get overwritten", (t) => {
  const { send, frame } = terminal(t);
  const favoritesFile = preferences(t);
  writeFileSync(favoritesFile, "[123]");
  sidebar(
    { read: () => [chat("chat-A", "term-A")], favoritesFile, focus: () => {} },
    false,
  );
  try {
    send("s");
    assert.match(stripVTControlCharacters(frame()), /Private task/);
    assert.match(stripVTControlCharacters(frame()), /Cannot save favorites/);
    assert.equal(readFileSync(favoritesFile, "utf8"), "[123]");
  } finally {
    send("\x03");
  }
});

test("only starred transitions play, even in a folded or filtered view", (t) => {
  const { send, frame } = terminal(t);
  const sounds: string[] = [];
  let item = chat("one", "term");
  sidebar(
    {
      read: () => [item],
      focus: () => {},
      starSound: (cue) => sounds.push(cue),
    },
    false,
  );
  const change = (state: (typeof states)[number]) => {
    item = { ...item, state };
    send("rr");
  };
  try {
    change(states[0]); // Unstarred input prompt.
    send("srcg");
    assert.deepEqual(sounds, []);
    change(states[2]);
    change(states[0]);
    change(states[2]);
    change(states[1]);
    change(states[3]); // Reviewing a result only clears the badge.
    assert.deepEqual(sounds, ["request", "stop"]);
    change(states[2]);
    change(states[3]); // Focused chats can return straight to idle.
    assert.deepEqual(sounds, ["request", "stop", "stop"]);
    send("m");
    assert.match(stripVTControlCharacters(frame()), /Star sounds off/);
    change(states[0]);
    send("mr");
    assert.deepEqual(sounds, ["request", "stop", "stop"]);
    change(states[2]);
    item = { ...chat("", "term"), agent: "", state: states[5] };
    send("rr");
    assert.deepEqual(sounds, ["request", "stop", "stop", "stop"]);
  } finally {
    send("\x03");
  }
});

test("restoration and reconnection stay quiet, then a fresh request rings once", (t) => {
  const { send } = terminal(t);
  const favoritesFile = preferences(t);
  const sounds: string[] = [];
  let row = {
    ...chat("one", "term"),
    state: states[2] as (typeof states)[number],
    offline: false,
  };
  let missing = false;
  const source = {
    read: () => (missing ? [] : [row]),
    focus: () => {},
    favoritesFile,
    starSound: (cue: string) => sounds.push(cue),
  };
  sidebar(source, false);
  send("s\x03");
  row.state = states[0];
  sidebar(source, false);
  try {
    send("r");
    row.offline = true;
    send("r");
    row.offline = false;
    row.state = states[1];
    send("r");
    missing = true;
    send("r");
    missing = false;
    row.state = states[0];
    send("r");
    row = { ...row, ...chat("one", "changed"), state: states[1] };
    send("r");
    row = { ...row, ...chat("new", "changed"), state: states[0] };
    send("rr");
    assert.deepEqual(sounds, []);
    send("s");
    row.state = states[2];
    send("r");
    row.state = states[0];
    send("rr");
    assert.deepEqual(sounds, ["request"]);
    send("s");
    row.state = states[1];
    send("rr");
    assert.deepEqual(sounds, ["request"]);
  } finally {
    send("\x03");
  }
});

test("simultaneous changes favor a request, demos stay silent", (t) => {
  const { send } = terminal(t);
  const sounds: string[] = [];
  for (const demoMode of [true, false]) {
    const first = {
      ...chat("one", "term1"),
      machine: "Desk",
      state: states[2] as (typeof states)[number],
    };
    const second = {
      ...chat("two", "term2"),
      machine: "Studio",
      active: false,
      state: states[2] as (typeof states)[number],
    };
    sidebar(
      {
        read: () => [first, second],
        focus: () => {},
        starSound: (cue) => sounds.push(cue),
      },
      demoMode,
    );
    try {
      send("sjjjs"); // The active task and the other machine's row.
      first.state = states[1];
      second.state = states[0];
      send("rr");
      assert.deepEqual(sounds, demoMode ? [] : ["request"]);
    } finally {
      send("\x03");
    }
  }
});

test("the @ picker creates on the requested host and leaves quick + intact", async (t) => {
  const { send, mouse, frame, stdout } = terminal(t);
  const items = demo();
  const made: string[] = [];
  const text = () => stripVTControlCharacters(frame());
  const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
  sidebar(
    {
      read: () => items,
      destinations: () => [
        { label: "Desk", online: true },
        { label: "Studio", online: true },
        { label: "Away", online: false },
        { label: "Laptop", online: true },
      ],
      focus: () => assert.fail("picker changed focus"),
      create: (project, anchor, destination) => {
        made.push(
          [project, destination ?? "auto", anchor?.machine ?? "new"].join("/"),
        );
      },
    },
    true,
  );
  try {
    assert.ok(text().includes("Orbit (6) + @"));
    send(mouse(16, 4));
    assert.ok(text().includes("Choose machine [@]"));
    send(mouse(16, 4, 0));
    assert.match(text(), /Orbit.*Desk.*Studio.*Away.*Offline.*Laptop/s);
    send("3");
    assert.deepEqual(made, []);
    send("\x1b");
    await new Promise<void>((resolve) => setTimeout(resolve, 45));
    assert.match(text(), /Orbit \(6\) \+ @/);
    stdout.columns = 30;
    stdout.emit("resize");
    send("jj@");
    send("2");
    await tick();
    assert.deepEqual(made, ["Orbit/Studio/Studio"]);
    send("@4");
    await tick();
    assert.equal(made[1], "Orbit/Laptop/new");
    send(mouse(14, 4, 0));
    await tick();
    assert.equal(made[2], "Orbit/auto/Desk");
  } finally {
    send("\x03");
  }
});

test("a destination coming online while choosing offers its own workspace before a mouse click", async (t) => {
  const { send, mouse, frame } = terminal(t);
  const items = demo();
  let online = false;
  const made: string[] = [];
  let refresh!: () => void;
  sidebar(
    {
      read: () =>
        items.map((t) => ({
          ...t,
          offline: t.machine === "Studio" && !online,
        })),
      poll: (notify) => {
        refresh = notify;
        notify();
      },
      destinations: () => [
        { label: "Desk", online: true },
        { label: "Studio", online },
      ],
      focus: () => assert.fail("unexpected focus"),
      create: (project, anchor, destination) => {
        made.push([project, anchor?.label, destination].join("/"));
      },
    },
    true,
  );
  try {
    send("@");
    assert.match(stripVTControlCharacters(frame()), /Studio · Offline/);
    online = true;
    refresh();
    assert.match(stripVTControlCharacters(frame()), /Studio · orbit-api/);
    send(mouse(9, 5, 0) + "\x1b[<0;9;5m");
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(made, ["Orbit/orbit-api/Studio"]);
  } finally {
    send("\x03");
  }
});
