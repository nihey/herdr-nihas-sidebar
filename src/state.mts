import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export function statePath(...parts: string[]) {
  return join(
    process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"),
    // Shared by existing launches, saved assignments and the Claude status line.
    "herdr-sidebar",
    ...parts,
  );
}

export function readState(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

export function writeState(file: string, data: unknown) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + "." + randomUUID();
  try {
    writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", {
      mode: 0o600,
      flag: "wx",
    });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}
