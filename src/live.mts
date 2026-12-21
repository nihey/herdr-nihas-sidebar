import { localLimits } from "./quota-source.mts";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import {
  clientArgs,
  machinePool,
  savedMachines,
  type Machine,
} from "./machines.mts";
import { configure } from "./model.mts";
import { statePath } from "./state.mts";
import { liveSession, sessionName } from "./session.mts";
import { sidebar } from "./sidebar.mts";
import { playStarSound } from "./star-sounds.mts";

const [herdr, name, file, right] = process.argv.slice(2);
const config = existsSync(file)
  ? configure(JSON.parse(readFileSync(file, "utf8")))
  : configure();
const remotes = savedMachines(herdr, config.machines);
const tmux = (...args: string[]) =>
  execFileSync("tmux", args, {
    encoding: "utf8",
    timeout: 2000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

let displayed = config.localLabel;
const machines: Machine[] = [undefined, ...remotes].map((remote) => {
  const session = liveSession(herdr, name, config, remote);
  const label = remote?.label ?? config.localLabel;
  function showClient() {
    // Only replace the client in the launcher's private pane. Each Herdr
    // server keeps its terminals and jobs alive across client switches.
    if (
      displayed !== label ||
      tmux("display-message", "-p", "-t", right, "#{pane_dead}") === "1"
    ) {
      tmux(
        "respawn-pane",
        "-k",
        "-t",
        right,
        ...clientArgs(herdr, name, remote),
      );
      displayed = label;
    }
    tmux("select-pane", "-t", right);
  }
  return {
    label,
    read: session.read,
    async create(project, anchor) {
      await session.create(project, anchor);
      showClient();
    },
    async focus(task) {
      await session.focus(task);
      showClient();
    },
  };
});
sidebar(
  {
    ...machinePool(machines),
    limits: localLimits(),
    showLimits: config.limits,
    pinned: config.pinned,
    favoritesFile: statePath(sessionName(name), "favorites.json"),
    starSound: playStarSound,
    hiddenFile: statePath(sessionName(name), "hidden-projects.json"),
  },
  false,
);
