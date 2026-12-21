import { execFileSync, spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { statePath } from "./state.mts";
import { type Task, states } from "./model.mts";

export function sessionName(name: string) {
  if (
    typeof name !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(name) ||
    name === "default"
  )
    throw new Error(
      "Use a named session (1–48 letters, numbers, _ or -, starting with a letter or number). The default session is reserved.",
    );
  return name;
}

export type Profile = {
  id: string;
  label: string;
  session: string;
  target: string;
};

export function resolveProfiles(names: string[], profiles: unknown): Profile[] {
  if (!Array.isArray(profiles))
    throw new Error("Cannot read saved Herdr machines.");
  const used = new Set<string>();
  return names.map((name) => {
    const matches = profiles.filter((p) => p?.label === name);
    const p = matches[0];
    if (
      matches.length !== 1 ||
      p.enabled !== true ||
      typeof p.id !== "string" ||
      !/^[a-f0-9]{32}$/.test(p.id) ||
      used.has(p.id) ||
      typeof p.target !== "string" ||
      !p.target ||
      /^-|[;\s\p{Cc}]/u.test(p.target)
    )
      throw new Error(
        "Check the enabled profile in herdr machine list: " + name,
      );
    used.add(p.id);
    return {
      id: p.id,
      label: name,
      target: p.target,
      session: sessionName(p.session),
    };
  });
}

export function savedMachines(
  herdr: string,
  names: string[],
  env = process.env,
) {
  if (!names.length) return [];
  return resolveProfiles(
    names,
    JSON.parse(
      execFileSync(herdr, ["machine", "list", "--json"], {
        env,
        encoding: "utf8",
        timeout: 3000,
        stdio: ["ignore", "pipe", "pipe"],
      }),
    ),
  );
}

// A stock local TUI connects every enabled profile in the background, even
// with the native sidebar hidden. Give just the TUI a separate client store.
// Start the named server first so shells keep the user's normal state paths.
export async function ensureLocalServer(
  herdr: string,
  local: string,
  env: NodeJS.ProcessEnv,
) {
  const prefix = ["--session", sessionName(local)];
  const options = {
    env,
    encoding: "utf8",
    timeout: 3000,
    maxBuffer: 16 * 1024 * 1024,
  } as const;
  function listed() {
    const result = spawnSync(herdr, [...prefix, "workspace", "list"], options);
    if (result.error) throw result.error;
    if (result.status === 0) {
      const workspaces = JSON.parse(result.stdout).result?.workspaces;
      if (Array.isArray(workspaces)) return workspaces.length;
    }
    if (result.stderr.includes('"server_not_running"')) return undefined;
    throw new Error("Cannot inspect the named Herdr session.");
  }
  if (listed() !== undefined) return;
  const server = spawn(herdr, [...prefix, "server"], {
    env,
    detached: true,
    stdio: "ignore",
  });
  server.unref();
  const deadline = Date.now() + 5000;
  do {
    await delay(75);
    const count = listed();
    if (count === undefined) continue;
    if (count === 0 && server.exitCode === null)
      execFileSync(
        herdr,
        [...prefix, "workspace", "create", "--cwd", process.cwd(), "--focus"],
        { ...options, stdio: "pipe" },
      );
    return;
  } while (Date.now() < deadline);
  throw new Error("The named Herdr session did not start.");
}

export function clientArgs(herdr: string, local: string, remote?: Profile) {
  const target = remote
    ? ["--remote", remote.target, "--session", sessionName(remote.session)]
    : ["--session", sessionName(local)];
  return ["env", "XDG_STATE_HOME=" + statePath("client"), herdr, ...target];
}

export type Machine = {
  label: string;
  read: () => Promise<Task[]>;
  focus: (task: Task) => Promise<void>;
  create?: (project: string, anchor?: Task) => Promise<void>;
};

type Entry = {
  machine: Machine;
  rows: Task[];
  status: "connecting" | "online" | "offline";
  pending?: Promise<void>;
};

// Each host has its own single in-flight request. Only the last successful
// task rows survive a failed poll, in memory, never the raw snapshot.
export function machinePool(machines: Machine[]) {
  const entries: Entry[] = machines.map((machine) => ({
    machine,
    rows: [],
    status: "connecting",
  }));
  let active = machines[0].label;
  const multi = entries.length > 1;
  function refresh(entry: Entry) {
    if (!entry.pending)
      entry.pending = entry.machine
        .read()
        .then((rows) => {
          entry.rows = rows;
          entry.status = "online";
        })
        .catch(() => {
          entry.status = "offline";
        })
        .finally(() => {
          entry.pending = undefined;
        });
    return entry.pending;
  }
  function read(): Task[] {
    const rows = entries.flatMap(({ machine, rows, status }) =>
      rows.map((t) => ({
        ...t,
        machine: multi ? machine.label : undefined,
        active: status === "online" && machine.label === active && t.active,
        offline: status !== "online",
      })),
    );
    return rows.sort(
      (a, b) =>
        Number(a.offline) - Number(b.offline) ||
        states.indexOf(a.state) - states.indexOf(b.state),
    );
  }
  return {
    read,
    destinations() {
      return entries.map(({ machine, status }) => ({
        label: machine.label,
        online: status === "online" && !!machine.create,
      }));
    },
    poll(notify: () => void) {
      for (const entry of entries)
        if (!entry.pending) void refresh(entry).then(notify);
    },
    status() {
      const missing = entries.filter((entry) => entry.status !== "online");
      if (!multi) return missing.length ? "Waiting for Herdr…" : "";
      return missing.length
        ? missing
            .map(
              (e) =>
                e.machine.label +
                " " +
                (e.status === "offline" ? "offline" : "connecting"),
            )
            .join(" · ")
        : active + " · " + entries.length + " machines online";
    },
    async verify() {
      // Never confirm removal against a poll that started before the keypress.
      await Promise.all(
        entries.map(async (entry) => {
          if (entry.pending) await entry.pending;
          await refresh(entry);
        }),
      );
      if (entries.some((e) => e.status !== "online"))
        throw new Error("Cannot verify all machines.");
      return read();
    },
    async create(project: string, anchor?: Task, destination?: string) {
      const entry =
        destination !== undefined || (anchor && multi)
          ? entries.find(
              (e) => e.machine.label === (destination ?? anchor?.machine),
            )
          : entries[0];
      if (
        !entry?.machine.create ||
        entry.status !== "online" ||
        anchor?.offline ||
        (anchor && multi && anchor.machine !== entry.machine.label)
      )
        throw new Error("Machine unavailable");
      if (destination && !anchor) {
        // The picker offered a new workspace. Recheck only its destination.
        if (entry.pending) await entry.pending;
        await refresh(entry);
        if (
          entry.status !== "online" ||
          entry.rows.some((t) => t.project === project)
        )
          throw new Error("Destination changed");
      }
      await entry.machine.create(project, anchor);
      active = entry.machine.label;
      if (entry.pending) await entry.pending;
      await refresh(entry);
    },
    async focus(task: Task) {
      const entry = multi
        ? entries.find((e) => e.machine.label === task.machine)
        : entries[0];
      if (!entry || task.offline || entry.status !== "online")
        throw new Error("Unavailable machine");
      // A server can reuse a pane ID after a disconnect. Check the original
      // terminal before sending a focus command, without retrying mutations.
      await refresh(entry);
      const fresh = entry.rows.find(
        (t) =>
          t.paneId === task.paneId &&
          t.tabId === task.tabId &&
          t.terminalId === task.terminalId,
      );
      if (entry.status !== "online" || !fresh || (multi && !fresh.terminalId))
        throw new Error("Task no longer available");
      await entry.machine.focus(fresh);
      active = entry.machine.label;
    },
  };
}
