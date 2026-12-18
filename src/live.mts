import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { configure } from "./model.mts";
import { statePath } from "./state.mts";
import { liveSession, sessionName } from "./session.mts";
import { sidebar } from "./sidebar.mts";
const [herdr, name, file, right] = process.argv.slice(2);
const config = existsSync(file)
  ? configure(JSON.parse(readFileSync(file, "utf8")))
  : configure();
const session = liveSession(herdr, name, config);
sidebar(
  {
    pinned: config.pinned,
    hiddenFile: statePath(
      "herdr-sidebar",
      sessionName(name),
      "hidden-projects.json",
    ),
    read: session.read,
    focus(task) {
      session.focus(task);
      execFileSync("tmux", ["select-pane", "-t", right], {
        timeout: 2000,
        stdio: "ignore",
      });
    },
  },
  false,
);
