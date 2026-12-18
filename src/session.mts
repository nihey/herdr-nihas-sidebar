import { execFileSync } from "node:child_process";
import {
  configure,
  focusArgs,
  tasks,
  type Snapshot,
  type Task,
} from "./model.mts";
import { statePath } from "./state.mts";
import { tabGroups } from "./tab-groups.mts";

export function sessionName(name: string) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(name) || name === "default")
    throw new Error(
      "Use a named session (1–48 letters, numbers, _ or -, starting with a letter or number). The default session is reserved.",
    );
  return name;
}
export function liveSession(
  herdr: string,
  name: string,
  config: ReturnType<typeof configure>,
) {
  const groupFile = statePath(
    "herdr-sidebar",
    sessionName(name),
    "tab-groups.json",
  );
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (key.startsWith("HERDR_")) delete env[key];
  const run = (args: string[]) =>
    execFileSync(herdr, ["--session", name, ...args], {
      env,
      encoding: "utf8",
      timeout: 3000,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  const snapshot = (): Snapshot =>
    JSON.parse(run(["api", "snapshot"])).result.snapshot;
  return {
    groupFile,
    snapshot,
    read: () => {
      const current = snapshot();
      return tasks(current, config, tabGroups(groupFile, current.panes));
    },
    focus: (task: Task) => {
      run(focusArgs(task));
    },
  };
}
