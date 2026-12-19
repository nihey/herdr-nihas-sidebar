import { setImmediate as flush } from "node:timers/promises";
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
import {
  codexPoll,
  CodexUnavailable,
  localLimits,
} from "../src/quota-source.mts";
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

test("Codex retries transient errors and distinguishes a weekly-only account", async (t) => {
  let time = 1000;
  t.mock.method(Date, "now", () => time);
  let calls = 0;
  const poll = codexPoll(
    async () => {
      calls++;
      if (calls !== 2) throw new Error("offline");
      return { Codex: { "7d": { left: 0.48 } } };
    },
    () => time,
  );
  const tick = () => new Promise<void>((resolve) => poll(resolve));
  const current = () => poll(() => assert.fail("unexpected poll"));
  const first = tick();
  assert.equal(current().codexStatus, "loading");
  await first;
  time += 29_999;
  assert.equal(current().codexStatus, "retrying");
  time++;
  await tick();
  const row = (w: number) => quotaRows(current(), w, (s) => s, false)[1];
  assert.match(row(30), /Codex · 0s\s+n\/a\s+48%/);
  time += 300_000;
  await tick();
  assert.match(row(44), /Codex · cached\s+n\/a\s+48%/);
  time += 600_000;
  await tick();
  assert.equal(current().Codex, undefined);
  assert.equal(calls, 4);
});

test("manual Codex refresh respects in-flight work and clears stale balances on sign-out", async () => {
  let time = 0;
  let calls = 0;
  const poll = codexPoll(
    async () => {
      if (calls++ === 0) return { Codex: { "5h": { left: 0.61 } } };
      throw new CodexUnavailable("401 Unauthorized private words");
    },
    () => time,
  );
  const refresh = () => new Promise<void>((resolve) => poll(resolve, true));
  const first = refresh();
  poll(() => assert.fail("duplicate request"), true);
  await first;
  time += 1_000;
  assert.ok(poll(() => {}, true).Codex);
  assert.equal(calls, 1);
  time += 10_000;
  await refresh();
  const data = poll(() => {});
  assert.equal(calls, 2);
  assert.equal(data.Codex, undefined);
  assert.equal(data.codexStatus, "sign in");
  assert.doesNotMatch(JSON.stringify(data), /private words/);
  assert.equal(new CodexUnavailable("ENOENT").reason, "no CLI");
  for (const width of [30, 38, 44]) {
    for (const codexStatus of [
      "loading",
      "retrying",
      "sign in",
      "no CLI",
      "no data",
    ] as const)
      assert.equal(
        quotaRows({ codexStatus }, width, (s) => s, false)[1].length,
        width,
      );
  }
});

test("a Codex window reset triggers a new reading even while the other window is valid", async () => {
  let time = 0;
  const poll = codexPoll(
    async () => ({
      Codex: {
        "5h":
          time < 20_000 ? { left: 0, reset: 20 } : { left: 1, reset: 18020 },
        "7d": { left: 0.52, reset: 50000 },
      },
    }),
    () => time,
  );
  const current = () => poll(() => {});
  const first = new Promise<void>((resolve) => poll(resolve));
  await first;
  time = 19_999;
  assert.equal(current().Codex?.["5h"]?.left, 0);
  time = 20_000;
  assert.equal(current().Codex?.["7d"]?.left, 0.52);
  await flush();
  assert.equal(current().Codex?.["5h"]?.left, 1);
});

test("a visible panel fetches updated Codex usage within a minute", async () => {
  let time = 0;
  const poll = codexPoll(
    async () => ({ Codex: { "7d": { left: time === 0 ? 0.85 : 0.72 } } }),
    () => time,
  );
  await new Promise<void>((resolve) => poll(resolve));
  time = 60_000;
  poll(() => {});
  await flush();
  assert.equal(poll(() => {}).Codex?.["7d"]?.left, 0.72);
});

test("manual refresh updates both CLIs, coalesces repeated keys and does not wait for Agy", async () => {
  let time = 0,
    codexCalls = 0,
    agyCalls = 0;
  let finish!: () => void;
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const poll = localLimits({
    codex: async () => ({
      Codex: { "7d": { left: ++codexCalls === 1 ? 0.61 : 0.52 } },
    }),
    agy: async () => {
      if (++agyCalls > 1) await waiting;
      return {
        "Agy · Gemini": { "5h": { left: agyCalls === 1 ? 0.49 : 0.33 } },
      };
    },
    claude: () => ({}),
    now: () => time,
  });
  const view = (manual = false) => poll(() => {}, manual);
  view();
  await flush();
  time = 9999;
  view(true);
  assert.equal(agyCalls, 1);
  time = 10000;
  view(true);
  await flush();
  assert.equal(view().Codex?.["7d"]?.left, 0.52);
  assert.equal(view()["Agy · Gemini"]?.["5h"]?.left, 0.49);
  time = 22500;
  view(true);
  assert.equal(agyCalls, 2);
  finish();
  await flush();
  assert.equal(view()["Agy · Gemini"]?.["5h"]?.left, 0.33);
});

test("the first Agy pool to reset refreshes both pools without looping on an expired timestamp", async () => {
  let time = 0,
    calls = 0;
  const poll = localLimits({
    codex: async () => ({}),
    claude: () => ({}),
    now: () => time,
    agy: async () => ({
      "Agy · Gemini": {
        "7d": { left: ++calls === 1 ? 0.8 : 0.79, reset: 400 },
      },
      "Agy · Claude/GPT": { "5h": { left: 0, reset: 20 } },
    }),
  });
  const view = () => poll(() => {});
  view();
  await flush();
  time = 20000;
  view();
  await flush();
  assert.equal(view()["Agy · Gemini"]?.["7d"]?.left, 0.79);
  await flush();
  assert.equal(calls, 2);
});

test("quota rows show the age of each reading without crowding out the columns", (t) => {
  const now = 1_800_000;
  t.mock.method(Date, "now", () => now);
  const panel = {
    ...sampleLimits,
    codexCheckedAt: now - 13_000,
    agyCheckedAt: now - 4_000,
    claudeCheckedAt: now - 25 * 60_000,
  };
  for (const width of [30, 32, 38, 44]) {
    const rows = quotaRows(panel, width, (s) => s, false);
    assert.ok(rows.every((row) => row.length === width));
    assert.match(rows[1], /13s/);
    assert.match(rows[2], /25m/);
    assert.match(rows[3], /4s/);
  }
});
