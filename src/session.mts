import { execFileSync } from "node:child_process";
import { configure, focusArgs, tasks, type Task } from "./model.mts";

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
  const run = (args: string[]) =>
    execFileSync(herdr, ["--session", sessionName(name), ...args], {
      encoding: "utf8",
      timeout: 3000,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  return {
    read: () =>
      tasks(JSON.parse(run(["api", "snapshot"])).result.snapshot, config),
    focus: (task: Task) => {
      run(focusArgs(task));
    },
  };
}
