import assert from "node:assert/strict";
import test from "node:test";
import { demo } from "../src/demo.mts";
import { groupsOf } from "../src/model.mts";
import { filterTabs, matchesView } from "../src/views.mts";

test("Running includes working agents only and excludes stale rows and pinned empties", () => {
  const rows = demo();
  const pinned = new Map([["Empty", 0]]);
  assert.deepEqual(
    groupsOf(rows, "running", pinned).map(([name, items]) => [
      name,
      items.length,
    ]),
    [
      ["Orbit", 1],
      ["Beacon", 1],
      ["Atlas", 1],
    ],
  );
  for (const item of rows) if (item.machine === "Studio") item.offline = true;
  assert.equal(rows.filter((t) => matchesView(t, "running")).length, 2);
  assert.equal(rows.filter((t) => matchesView(t, "needs")).length, 2);
  assert.equal(rows.filter((t) => matchesView(t, "all")).length, 12);
});
test("tab hit areas match painted cells on narrow and wide screens", () => {
  for (const width of [30, 32, 40, 44]) {
    for (const n of [12, 29, 135, 9999, 10000]) {
      const sample = demo();
      const rows = Array.from(
        { length: n },
        (_, i) => sample[i % sample.length],
      );
      const tabs = filterTabs(rows, width);
      assert.deepEqual(
        tabs.map((t) => t.view),
        ["all", "needs", "running", "starred"],
      );
      let last = 0;
      for (const t of tabs) {
        assert.ok(t.start > last);
        assert.equal(t.text.length, t.end - t.start + 1);
        assert.ok(t.end <= width);
        last = t.end;
      }
    }
  }
  assert.equal(filterTabs(demo(), 44)[2].text.trim(), "Running 3");
});

test("Starred shows saved rows across groups including offline ones without changing Needs you", () => {
  const rows = demo();
  const idle = rows.find((t) => t.state[0] === "idle")!;
  const remote = rows.find(
    (t) => t.project === "Beacon" && t.machine === "Studio",
  )!;
  idle.starred = remote.starred = true;
  remote.offline = true;
  assert.deepEqual(groupsOf(rows, "starred", new Map([["Empty", 0]])), [
    ["Orbit", [idle]],
    ["Beacon", [remote]],
  ]);
  assert.equal(matchesView(idle, "needs"), false);
  assert.equal(matchesView(remote, "needs"), false);
  assert.match(filterTabs(rows, 44)[3].text, /★ 2/);
});
