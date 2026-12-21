import { execFile } from "node:child_process";
import { join } from "node:path";
import { taskKey, type Task } from "./model.mts";

export type StarSound = "request" | "stop";

// Compare consecutive successful readings of the same live terminal. A
// request takes priority over completions that arrived in the same poll.
export function starSoundFor(
  previous: Task[],
  current: Task[],
): StarSound | undefined {
  const watched = new Map(
    previous.filter((t) => t.starred && !t.offline).map((t) => [taskKey(t), t]),
  );
  if (!watched.size) return;
  let stopped = false;
  for (const task of current) {
    if (task.offline) continue;
    const prior = watched.get(taskKey(task));
    if (!prior) continue;
    const before = prior.state[0],
      now = task.state[0];
    if (before === now) continue;
    // An agent that exits loses its conversation ID. Only a return to a
    // shell in the same terminal confirms that this particular run stopped.
    if (now === "shell") {
      if (task.terminalId && (before === "working" || before === "blocked"))
        stopped = true;
      continue;
    }
    if (!task.starred || task.favoriteId !== prior.favoriteId) continue;
    if (now === "blocked") return "request";
    if (now === "done" || (now === "idle" && before === "working"))
      stopped = true;
  }
  if (stopped) return "stop";
}

export function playStarSound(cue: StarSound) {
  const file = join(import.meta.dirname, "sounds", cue + ".wav");
  const players =
    process.platform === "darwin" ? ["afplay"] : ["pw-play", "paplay", "aplay"];
  function play(index: number) {
    const player = players[index];
    if (!player) return;
    execFile(player, [file], { timeout: 2500 }, (error) => {
      if (error && !error.killed) play(index + 1);
    });
  }
  play(0);
}
