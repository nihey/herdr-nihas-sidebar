import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectRemoval } from "../src/project-removal.mts";

const del = "\x1b[3~";
const empty = () => [];

test("Delete only accepts an empty header and defaults to cancel", () => {
  const removal = new ProjectRemoval();
  assert.equal(removal.handle(del, undefined, empty), true);
  assert.equal(removal.pending, undefined);
  assert.equal(removal.handle("y", undefined, empty), false);
  for (const key of ["n", "\r", "\x1b", del, "f"]) {
    removal.handle(del, "Orbit", empty);
    assert.equal(removal.pending, "Orbit");
    removal.handle(key, "Orbit", () => {
      throw new Error("should not read");
    });
    assert.equal(removal.pending, undefined);
    assert.equal(removal.message, "");
    assert.equal(removal.hidden.size, 0);
  }
});

test("a returning task or failed refresh protects the group", () => {
  const active = () => [{ project: "Orbit" }];
  const removal = new ProjectRemoval();
  removal.handle(del, "Orbit", empty);
  removal.refresh(active());
  assert.equal(removal.pending, undefined);
  for (const read of [
    active,
    () => {
      throw new Error("offline");
    },
  ]) {
    removal.handle(del, "Orbit", empty);
    removal.handle("y", "Orbit", read);
    assert.equal(removal.pending, undefined);
    assert.equal(removal.hidden.size, 0);
    assert.match(removal.message, /kept/i);
  }
});

test("confirmation saves only the original group, privately and per session", (t) => {
  const root = mkdtempSync(join(tmpdir(), "sidebar-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "one", "hidden.json");
  const removal = new ProjectRemoval(file);
  removal.handle(del, "Orbit", empty);
  removal.refresh([{ project: "Beacon" }]);
  removal.handle("y", "Beacon", empty);
  assert.deepEqual([...new ProjectRemoval(file).hidden], ["Orbit"]);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(
    new ProjectRemoval(join(root, "two", "hidden.json")).hidden.size,
    0,
  );
  writeFileSync(file, "bad data");
  removal.handle(del, "Beacon", empty);
  removal.handle("Y", "Beacon", empty);
  assert.equal(readFileSync(file, "utf8"), "bad data");
  assert.match(removal.message, /kept/i);
});
