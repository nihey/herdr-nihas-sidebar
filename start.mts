import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { join, resolve } from "node:path";
import { configure, states, taskKey } from "./src/model.mts";
import {
  clientArgs,
  ensureLocalServer,
  savedMachines,
  sessionName,
} from "./src/machines.mts";

async function start() {
  const { values } = parseArgs({
    options: {
      session: { type: "string" },
      config: { type: "string" },
      demo: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(
      "node start.mts [--session sidebar] [--config path.json]\nnode start.mts --demo\nAlt+Left/Right changes panes. Alt+Q detaches the client.",
    );
    return;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error("Run in an interactive terminal.");
  if (values.demo) {
    if (values.session || values.config)
      throw new Error("The demo only uses sample data.");
    const { sidebar } = await import("./src/sidebar.mts");
    const { demo, sampleLimits } = await import("./src/demo.mts");
    const items = demo();
    let offline = false;
    sidebar(
      {
        limits: () => sampleLimits,
        destinations: () => [
          { label: "Desk", online: true },
          { label: "Studio", online: !offline },
        ],
        create(project, anchor, destination) {
          const sample =
            anchor ?? items.find((item) => item.project === project);
          if (!sample || (destination === "Studio" && offline))
            throw new Error("Unavailable");
          for (const item of items) item.active = false;
          const n = items.length + 1;
          items.push({
            ...sample,
            project,
            machine: destination ?? sample.machine,
            label: anchor?.label ?? project,
            active: true,
            paneId: "p" + n,
            tabId: "t" + n,
            title: "Terminal " + n,
            agent: "",
            state: states[5],
          });
        },
        read: () =>
          items
            .map((t) => ({ ...t, offline: offline && t.machine === "Studio" }))
            .sort((a, b) => Number(a.offline) - Number(b.offline)),
        status: () =>
          offline
            ? "Studio offline · x reconnect"
            : "Desk + Studio · x disconnect Studio",
        toggleOffline() {
          offline = !offline;
          if (offline)
            for (const t of items) if (t.machine === "Studio") t.active = false;
        },
        focus: (selected) => {
          for (const t of items) t.active = taskKey(t) === taskKey(selected);
        },
      },
      true,
    );
    return;
  }
  const root = import.meta.dirname;
  const session = sessionName(values.session ?? "sidebar");
  const file = values.config
    ? resolve(values.config)
    : join(root, "config.json");
  const config =
    values.config || existsSync(file)
      ? configure(JSON.parse(readFileSync(file, "utf8")))
      : configure();
  const env = { ...process.env };
  const herdr = env.HERDR_BIN_PATH || "herdr";
  // Never route commands via the launching pane's inherited socket.
  for (const k of Object.keys(env))
    if (k.startsWith("HERDR_") || k === "TMUX" || k === "TMUX_PANE")
      delete env[k];
  env.HERDR_CONFIG_PATH = join(root, "herdr.toml");
  execFileSync(herdr, ["config", "check"], { env, stdio: "pipe" });
  savedMachines(herdr, config.machines, env);
  execFileSync("tmux", ["-V"], { env, stdio: "pipe" });
  await ensureLocalServer(herdr, session, env);
  const base = [
    "-L",
    "herdr-nihas-sidebar-" + randomUUID(),
    "-f",
    join(root, "tmux.conf"),
  ];
  const tmux = (...args: string[]) =>
    execFileSync("tmux", [...base, ...args], { env, encoding: "utf8" });
  // Multi-argument tmux commands execute directly. No shell evaluates paths.
  const right = tmux(
    "new-session",
    "-d",
    "-P",
    "-F",
    "#{pane_id}",
    "-s",
    "layout",
    "-x",
    String(Math.max(110, process.stdout.columns)),
    "-y",
    String(Math.max(24, process.stdout.rows)),
    ...clientArgs(herdr, session),
  ).trim();
  try {
    if (config.machines.length)
      tmux("set-option", "-p", "-t", right, "remain-on-exit", "on");
    tmux(
      "split-window",
      "-d",
      "-h",
      "-b",
      "-l",
      "44",
      "-t",
      right,
      process.execPath,
      join(root, "src/live.mts"),
      herdr,
      session,
      file,
      right,
    );
    const result = spawnSync(
      "tmux",
      [...base, "attach-session", "-t", "layout"],
      { env, stdio: "inherit" },
    );
    if (result.error) throw result.error;
    if (result.status !== 0)
      throw new Error("Could not attach the tmux client");
  } finally {
    // Only this launcher's random tmux server. Herdr owns its persistent session.
    spawnSync("tmux", [...base, "kill-session", "-t", "layout"], {
      env,
      stdio: "ignore",
    });
  }
}
start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
