import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("the two original notification sounds are short, distinct mono PCM files", () => {
  const clips = ["request", "stop"].map((name) =>
    readFileSync(new URL("../src/sounds/" + name + ".wav", import.meta.url)),
  );
  for (const wav of clips) {
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.toString("ascii", 8, 12), "WAVE");
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt16LE(34), 16);
    const seconds = wav.readUInt32LE(40) / wav.readUInt32LE(28);
    assert.ok(seconds > 0.25 && seconds < 1);
    const samples = new Int16Array(
      wav.buffer,
      wav.byteOffset + 44,
      (wav.length - 44) / 2,
    );
    assert.ok(samples.some((n) => Math.abs(n) > 2000));
    assert.ok(samples.every((n) => Math.abs(n) < 20000));
  }
  assert.notDeepEqual(clips[0], clips[1]);
});

test("a missing audio player is harmless and fallback receives just the chosen sound path", (t) => {
  const root = mkdtempSync(join(tmpdir(), "sidebar-audio-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const run = () =>
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import {playStarSound} from "./src/star-sounds.mts"; playStarSound("request")`,
      ],
      {
        env: { PATH: root },
        cwd: new URL("../", import.meta.url),
        timeout: 5000,
      },
    );
  run();
  const player = process.platform === "darwin" ? "afplay" : "paplay";
  writeFileSync(
    join(root, player),
    '#!/bin/sh\nprintf "%s\\n" "$@" > "$PATH/args"\n',
    { mode: 0o700 },
  );
  run();
  assert.equal(
    readFileSync(join(root, "args"), "utf8").trim(),
    fileURLToPath(new URL("../src/sounds/request.wav", import.meta.url)),
  );
});
