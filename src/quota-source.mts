import { execFile, spawn } from "node:child_process";
import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { agyLimits, codexLimits, type Limits } from "./limits.mts";
import { readState, statePath } from "./state.mts";

const execute = promisify(execFile);
const cwd = homedir();

export function readCodex(): Promise<Limits> {
  return new Promise((resolve, reject) => {
    const child = spawn("codex", ["app-server", "--listen", "stdio://"], {
      cwd,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const input = createInterface({ input: child.stdout });
    const timer = setTimeout(() => finish(), 20000);
    let finished = false;
    function finish(value?: Limits) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      input.close();
      child.stdin.end();
      child.kill();
      if (value) resolve(value);
      else reject(new Error("Codex usage unavailable"));
    }
    child.on("error", () => finish());
    child.stdin.on("error", () => finish());
    child.on("exit", () => finish());
    function send(msg: object) {
      child.stdin.write(JSON.stringify(msg) + "\n");
    }
    input.on("line", (line) => {
      try {
        const reply = JSON.parse(line);
        if (reply.id === 1 && reply.result) {
          send({ method: "initialized" });
          send({ method: "account/rateLimits/read", id: 2, params: {} });
        } else if (reply.id === 2 && reply.result)
          finish(codexLimits(reply.result));
        else if (reply.error) finish();
      } catch {
        finish();
      }
    });
    send({
      id: 1,
      method: "initialize",
      params: {
        clientInfo: {
          name: "herdr_sidebar",
          title: "Herdr Sidebar",
          version: "1.0",
        },
      },
    });
  });
}

export async function readAgy() {
  const { stdout } = await execute("agy", ["usage", "--json"], {
    cwd,
    timeout: 30000,
    maxBuffer: 1024 * 1024,
    killSignal: "SIGKILL",
  });
  return agyLimits(JSON.parse(stdout));
}

export function readClaude(): Limits {
  try {
    const data = readState(
      statePath("herdr-sidebar", "limits", "claude.json"),
    ) as { at: number; limits: Limits["Claude"] };
    if (
      data &&
      Number.isFinite(data.at) &&
      Date.now() >= data.at &&
      Date.now() - data.at < 30 * 60_000
    )
      return { Claude: data.limits };
  } catch {
    /* No recent status line. */
  }
  return {};
}

// Invoked only while the local quota panel is visible. Never wait on a
// provider in the input or refresh path, and never run a prompt.
export function localLimits() {
  let next = 0;
  let codex: Limits = {},
    agy: Limits = {};
  return (notify: () => void) => {
    if (Date.now() >= next) {
      next = Date.now() + 5 * 60_000;
      void readCodex()
        .catch(() => ({}))
        .then((result) => {
          codex = result;
          notify();
        });
      void readAgy()
        .catch(() => ({}))
        .then((result) => {
          agy = result;
          notify();
        });
    }
    return { ...codex, ...agy, ...readClaude() };
  };
}
