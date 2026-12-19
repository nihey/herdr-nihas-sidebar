import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { type TestContext } from "node:test";
import { stripVTControlCharacters } from "node:util";
import { states } from "../src/model.mts";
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
