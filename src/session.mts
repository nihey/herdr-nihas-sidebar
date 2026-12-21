import { addTerminal } from "./terminal.mts";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import {
  configure,
  focusArgs,
  tasks,
  type Snapshot,
  type Task,
} from "./model.mts";
import { statePath } from "./state.mts";
import { tabGroups } from "./tab-groups.mts";
import { type Profile, sessionName } from "./machines.mts";
export { sessionName };
const execute = promisify(execFile);

export function sessionFile(local: string, remote?: Profile) {
  const parts = remote
    ? ["machines", remote.id, sessionName(remote.session)]
    : [];
  return statePath(sessionName(local), ...parts, "tab-groups.json");
}

export function liveSession(
  herdr: string,
  name: string,
  config: ReturnType<typeof configure>,
  remote?: Profile,
) {
  const groupFile = sessionFile(name, remote);
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (key.startsWith("HERDR_")) delete env[key];
  const prefix = remote
    ? ["--machine", remote.id]
    : ["--session", sessionName(name)];
  const opts = {
    env,
    encoding: "utf8",
    timeout: remote ? 10000 : 3000,
    maxBuffer: 16 * 1024 * 1024,
    killSignal: "SIGKILL",
  } as const;
  const snapshotArgs = [...prefix, "api", "snapshot"];
  function parse(raw: string): Snapshot {
    const s: Snapshot = JSON.parse(raw).result.snapshot;
    if (
      !Array.isArray(s.panes) ||
      !Array.isArray(s.tabs) ||
      !Array.isArray(s.workspaces)
    )
      throw new Error("Invalid Herdr snapshot");
    return s;
  }
  const snapshot = () =>
    parse(
      execFileSync(herdr, snapshotArgs, {
        ...opts,
        stdio: ["ignore", "pipe", "pipe"],
      }),
    );
  const fetchSnapshot = async () =>
    parse((await execute(herdr, snapshotArgs, opts)).stdout);
  return {
    groupFile,
    async create(project: string, anchor?: Task) {
      await addTerminal(project, anchor, {
        file: groupFile,
        snapshot: fetchSnapshot,
        group: (label) => config.aliases.get(label.toLowerCase()) ?? label,
        execute: async (args) =>
          JSON.parse((await execute(herdr, [...prefix, ...args], opts)).stdout)
            .result,
      });
    },
    snapshot,
    async read() {
      const current = await fetchSnapshot();
      return tasks(
        current,
        config,
        tabGroups(groupFile, current.panes),
        remote,
      );
    },
    async focus(task: Task) {
      await execute(herdr, [...prefix, ...focusArgs(task)], opts);
    },
  };
}
