import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("remote tab assignments use the selected profile and never infer a tab from the local shell", (t) => {
  const root = mkdtempSync(join(tmpdir(), "sidebar-remote-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const config = join(root, "projects.json");
  const binary = join(root, "fake-herdr");
  writeFileSync(
    config,
    JSON.stringify({
      machines: ["Studio"],
      projects: [{ name: "Orbit", labels: ["orbit-web"] }],
    }),
  );
  // Both endpoints return identical identifiers. Refuse any unexpected API call.
  writeFileSync(
    binary,
    `#!/usr/bin/env node
const args=process.argv.slice(2).join(" ");
const id="b".repeat(32);
if(args==="machine list --json"){
  console.log(JSON.stringify([{label:"Studio",id,target:"studio-host",session:"work",enabled:true}]));
} else {
  if(!["--machine "+id+" api snapshot","--session desk api snapshot"].includes(args))process.exit(2);
  if(process.env.HERDR_SOCKET_PATH || process.env.HERDR_TAB_ID)process.exit(3);
  const snapshot={
    workspaces:[{workspace_id:"w1",number:1,label:"Other"}],
    tabs:[{tab_id:"w1:t1",number:1}],
    panes:[{workspace_id:"w1",pane_id:"w1:p1",terminal_id:"shared",tab_id:"w1:t1",cwd:"/projects/orbit-web/src"}]
  };
  console.log(JSON.stringify({result:{snapshot}}));
}
`,
    { mode: 0o700 },
  );
  const run = (...args: string[]) =>
    execFileSync(
      process.execPath,
      ["src/group.mts", "--config", config, ...args],
      {
        encoding: "utf8",
        stdio: "pipe",
        env: {
          ...process.env,
          XDG_STATE_HOME: root,
          HERDR_BIN_PATH: binary,
          HERDR_SESSION: "desk",
          HERDR_SOCKET_PATH: "unused",
          HERDR_TAB_ID: "w1:t1",
          HERDR_PANE_ID: "w1:p1",
        },
      },
    );
  const remote = (...args: string[]) => run("--machine", "Studio", ...args);
  assert.throws(
    () => run("--machine", "Unlisted", "--list"),
    /listed in the sidebar config/,
  );
  assert.throws(() => remote("--project", "Wrong"), /Tab not found/);
  assert.match(remote("w1:t1"), /→ Orbit/);
  assert.match(remote("--list"), /w1:t1\tOrbit/);
  assert.match(run("--list"), /w1:t1\tOther/);
  assert.match(run("--project", "Desk only"), /→ Desk only/);
  assert.match(remote("w1:t1", "--reset"), /→ Other/);
  assert.match(run("--list"), /w1:t1\tDesk only/);
});
