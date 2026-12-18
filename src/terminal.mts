import { isAbsolute } from "node:path";
import type { Task, Snapshot } from "./model.mts";
import { tabGroups, setTabGroup } from "./tab-groups.mts";

export function projectTarget(rows: Task[]) {
  const live = rows.filter((t) => !t.offline);
  return (
    live.find((t) => t.active) ??
    live.sort(
      (a, b) =>
        a.ref.localeCompare(b.ref, "en", { numeric: true }) ||
        a.paneId.localeCompare(b.paneId, "en", { numeric: true }),
    )[0]
  );
}

// Validate the selected pane again on its own machine. Never interpret a title
// or folder as a command. A tab-only assignment follows the newly created tab.
export async function addTerminal(
  project: string,
  anchor: Task | undefined,
  session: {
    file: string;
    snapshot: () => Snapshot | Promise<Snapshot>;
    group: (label: string) => string;
    execute: (
      args: string[],
    ) => Promise<{ root_pane: Snapshot["panes"][number] }>;
  },
) {
  const s = await session.snapshot();
  let args: string[];
  let natural: string;
  if (anchor) {
    const pane = s.panes.find(
      (p) =>
        p.pane_id === anchor.paneId &&
        p.tab_id === anchor.tabId &&
        p.terminal_id === anchor.terminalId,
    );
    const space = s.workspaces.find(
      (w) => w.workspace_id === pane?.workspace_id,
    );
    if (
      anchor.offline ||
      !pane?.terminal_id ||
      !space ||
      // Herdr also assigns IDs such as wA and wB7. Preserve their case.
      !/^w[A-Za-z0-9]+$/.test(space.workspace_id)
    )
      throw new Error("Unavailable terminal");
    natural = session.group(space.label || "Workspace " + space.number);
    const group =
      tabGroups(session.file, s.panes, true).get(pane.tab_id) ?? natural;
    if (group !== project) throw new Error("Project changed");
    const cwd = pane.cwd || pane.foreground_cwd;
    args = [
      "tab",
      "create",
      "--workspace",
      space.workspace_id,
      ...(cwd && isAbsolute(cwd) ? ["--cwd", cwd] : []),
      "--focus",
    ];
  } else {
    natural = session.group(project);
    args = ["workspace", "create", "--label", project, "--focus"];
  }
  const { root_pane: created } = await session.execute(args);
  if (natural !== project) {
    const fresh = await session.snapshot();
    if (
      !created?.terminal_id ||
      !fresh.panes.some(
        (p) =>
          p.terminal_id === created.terminal_id && p.tab_id === created.tab_id,
      )
    )
      throw new Error("Cannot verify the new terminal");
    setTabGroup(session.file, fresh.panes, created.tab_id, project);
  }
}
