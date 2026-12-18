import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync, readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  agyLimits,
  codexLimits,
  percent,
  quotaRows,
  claudeLimits,
} from "../src/limits.mts";
import { sampleLimits } from "../src/demo.mts";
import { configure } from "../src/model.mts";
test("Codex windows are identified by duration and expired readings are hidden", () => {
  const raw = codexLimits({
    rateLimits: {
      primary: { usedPercent: 20, windowDurationMins: 10080, resetsAt: 50 },
      secondary: null,
    },
  });
  assert.equal(percent(raw.Codex?.["7d"], 49), "80%");
  assert.equal(percent(raw.Codex?.["7d"], 50), "—");
  assert.equal(percent(raw.Codex?.["5h"]), "—");
  assert.equal(
    percent(
      codexLimits({
        rateLimitsByLimitId: {
          codex: { secondary: { windowDurationMins: 300, usedPercent: 0 } },
        },
      }).Codex?.["5h"],
    ),
    "100%",
  );
  assert.equal(
    percent(claudeLimits({ five_hour: { used_percentage: 100 } })["5h"]),
    "0%",
  );
  assert.equal(percent({ left: 0.002 }), "<1%");
  for (const left of [-1, 1.1, NaN, Infinity])
    assert.equal(percent({ left }), "—");
});
test("Agy's model pools stay separate and use fractions remaining", () => {
  const data = agyLimits({
    command: {
      data: {
        groups: [
          {
            buckets: [
              {
                id: "gemini-weekly",
                window: "weekly",
                remaining_fraction: 0.41,
              },
            ],
          },
          {
            buckets: [
              { id: "3p-5h", window: "5h", remaining_fraction: 1 },
              { id: "3p-weekly", window: "weekly", remaining_fraction: 0.92 },
            ],
          },
        ],
      },
    },
  });
  assert.equal(percent(data["Agy · Gemini"]?.["7d"]), "41%");
  assert.equal(percent(data["Agy · Claude/GPT"]?.["7d"]), "92%");
  assert.equal(percent(data["Agy · Claude/GPT"]?.["5h"]), "100%");
  assert.equal(data.Claude, undefined);
});
test("the quota panel fits without wrapping and is opt-in for live launches", () => {
  assert.equal(configure().limits, false);
  assert.throws(() => configure({ projects: [], limits: "false" }));
  for (const w of [30, 32, 38, 44]) {
    const rows = quotaRows(sampleLimits, w, (s) => s, false);
    assert.equal(rows.length, 5);
    assert.ok(rows.every((r) => r.length === w));
  }
});
test("the Claude status-line filter preserves stdin but caches only quota values", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sidebar-quota-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = JSON.stringify({
    workspace: "private workspace",
    rate_limits: {
      seven_day: {
        used_percentage: 11,
        resets_at: 12345,
        other: "private text",
      },
    },
  });
  const run = (input: string) =>
    execFileSync(process.execPath, ["src/claude-limits.mts", "--pipe"], {
      input,
      encoding: "utf8",
      env: { ...process.env, XDG_STATE_HOME: dir },
    });
  assert.equal(run(input), input);
  assert.equal(run("bad input"), "bad input");
  const file = join(dir, "herdr-sidebar", "limits", "claude.json");
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const saved = readFileSync(file, "utf8");
  assert.doesNotMatch(saved, /private/);
  assert.deepEqual(JSON.parse(saved).limits, {
    "7d": { left: 0.89, reset: 12345 },
  });
});
