import { execFile, spawn } from "node:child_process";
import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import {
  agyLimits,
  codexLimits,
  percent,
  type Limits,
  type Panel,
} from "./limits.mts";
import { readState, statePath } from "./state.mts";

const execute = promisify(execFile);
const cwd = homedir();

export class CodexUnavailable extends Error {
  readonly reason: "sign in" | "no CLI" | "retrying";
  constructor(message = "") {
    super("Codex usage unavailable");
    this.reason =
      message === "ENOENT"
        ? "no CLI"
        : /\b401\b|unauthorized|not logged in|login required|requires chatgpt authentication/i.test(
              message,
            )
          ? "sign in"
          : "retrying";
  }
}

export function readCodex(): Promise<Limits> {
  return new Promise((resolve, reject) => {
    const child = spawn("codex", ["app-server", "--listen", "stdio://"], {
      cwd,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const input = createInterface({ input: child.stdout });
    const timer = setTimeout(() => finish(), 20000);
    let finished = false;
    function finish(value?: Limits, error?: string) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      input.close();
      child.stdin.end();
      child.kill();
      if (value) resolve(value);
      else reject(new CodexUnavailable(error));
    }
    child.on("error", (e: NodeJS.ErrnoException) => finish(undefined, e.code));
    child.stdin.on("error", () => finish());
    child.on("close", () => finish());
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
        else if ((reply.id === 1 || reply.id === 2) && reply.error)
          finish(undefined, reply.error.message);
      } catch {
        finish();
      }
    });
    send({
      id: 1,
      method: "initialize",
      params: {
        clientInfo: {
          name: "herdr_nihas_sidebar",
          title: "Herdr Nihas Sidebar",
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

export function readClaude(): Panel {
  try {
    const data = readState(statePath("limits", "claude.json")) as {
      at: number;
      limits: Limits["Claude"];
    };
    if (
      data &&
      Number.isFinite(data.at) &&
      Date.now() >= data.at &&
      Date.now() - data.at < 30 * 60_000
    )
      return { Claude: data.limits, claudeCheckedAt: data.at };
  } catch {
    /* No recent status line. */
  }
  return {};
}

const interval = 60_000;
const manualCooldown = 10_000;
const maxBackoff = 5 * 60_000;
const cacheLifetime = 15 * 60_000;

// Either window can roll over first. Ignore resets already in the past so
// a lagging provider cannot start a tight loop from its own completion.
function nextCheck(checked: number, limits: Limits) {
  let next = checked + interval;
  for (const row of Object.values(limits)) {
    for (const q of Object.values(row ?? {})) {
      if (q?.reset && q.reset * 1000 > checked)
        next = Math.min(next, q.reset * 1000);
    }
  }
  return next;
}

// Keep only a recent reading in memory. A successful response replaces both
// windows together, since a different account may report weekly usage only.
export function codexPoll(read = readCodex, now = Date.now) {
  let pending = false,
    next = 0,
    retry = 30_000,
    checked = 0,
    manualAfter = 0;
  let last: Limits["Codex"];
  let status: Panel["codexStatus"] = "loading";
  return (notify: () => void, manual = false): Panel => {
    const time = now();
    if (
      last &&
      (time - checked >= cacheLifetime ||
        !Object.values(last).some((q) => percent(q, time / 1000) !== "—"))
    ) {
      last = undefined;
      status = "retrying";
      next = 0;
    }
    if (!pending && (time >= next || (manual && time >= manualAfter))) {
      pending = true;
      manualAfter = time + manualCooldown;
      if (!last) status = "loading";
      void read()
        .then(
          ({ Codex }) => {
            checked = now();
            last =
              Codex &&
              Object.values(Codex).some(
                (q) => percent(q, checked / 1000) !== "—",
              )
                ? Codex
                : undefined;
            status = last ? undefined : "no data";
            next = nextCheck(checked, { Codex });
            retry = 30_000;
          },
          (error) => {
            const reason =
              error instanceof CodexUnavailable ? error.reason : "retrying";
            if (reason !== "retrying") last = undefined;
            status = last ? "cached" : reason;
            next = now() + (reason === "retrying" ? retry : maxBackoff);
            retry = Math.min(maxBackoff, 2 * retry);
          },
        )
        .finally(() => {
          pending = false;
          notify();
        });
    }
    return {
      Codex: last,
      codexStatus: status,
      codexCheckedAt: last ? checked : undefined,
    };
  };
}

// Invoked only while the local quota panel is visible. Never wait on a
// provider in the input or refresh path, and never run a prompt.
export function localLimits({
  codex = readCodex,
  agy = readAgy,
  claude = readClaude,
  now = Date.now,
} = {}) {
  let next = 0,
    manualAfter = 0,
    pending = false;
  const pollCodex = codexPoll(codex, now);
  let lastAgy: Panel = {};
  return (notify: () => void, manual = false): Panel => {
    const time = now();
    if (!pending && (time >= next || (manual && time >= manualAfter))) {
      pending = true;
      manualAfter = time + manualCooldown;
      void agy()
        .then(
          (result) => {
            const checked = now();
            lastAgy = { ...result, agyCheckedAt: checked };
            next = nextCheck(checked, result);
          },
          () => {
            lastAgy = {};
            next = now() + interval;
          },
        )
        .finally(() => {
          pending = false;
          notify();
        });
    }
    return { ...pollCodex(notify, manual), ...lastAgy, ...claude() };
  };
}
