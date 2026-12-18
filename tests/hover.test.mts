import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { demo } from "../src/demo.mts";
import { sidebar } from "../src/sidebar.mts";

test("hover shows the project shortcut without selecting, creating or cancelling", async (t) => {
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
