#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { groupCommand } from "./group-command.mts";
import { configure, tasks } from "./model.mts";
import { liveSession, sessionName } from "./session.mts";

try {
  console.log(
    groupCommand(
      "node src/group.mts [--session NAME] [--config FILE]",
      (name, configFile) => {
        const session = sessionName(
          name ?? process.env.HERDR_SESSION ?? "sidebar",
        );
        const file =
          configFile ?? join(import.meta.dirname, "..", "config.json");
        const config =
          configFile || existsSync(file)
            ? configure(JSON.parse(readFileSync(file, "utf8")))
            : configure();
        const live = liveSession(
          process.env.HERDR_BIN_PATH || "herdr",
          session,
          config,
        );
        const snapshot = live.snapshot();
        const projects = new Map(
          [...config.pinned.keys()].map((n) => [n.toLowerCase(), n]),
        );
        return {
          file: live.groupFile,
          panes: snapshot.panes,
          tasks: tasks(snapshot, config),
          match: (part) =>
            config.aliases.get(part.toLowerCase()) ??
            projects.get(part.toLowerCase()),
          current:
            process.env.HERDR_SESSION === session &&
            snapshot.panes.some(
              (p) =>
                p.tab_id === process.env.HERDR_TAB_ID &&
                p.pane_id === process.env.HERDR_PANE_ID,
            )
              ? process.env.HERDR_TAB_ID
              : undefined,
        };
      },
    ),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : "Cannot group tab.");
  process.exitCode = 1;
}
