import { parseArgs } from "node:util";
import {
  directoryProject,
  displayName,
  setTabGroup,
  tabGroups,
  type MatchProject,
  type TabPane,
} from "./tab-groups.mts";

type Context = {
  file: string;
  panes: TabPane[];
  tasks: { tabId: string; project: string; title: string }[];
  match: MatchProject;
  current?: string;
};

export function groupCommand(
  usage: string,
  connect: (session?: string, config?: string, machine?: string) => Context,
  args = process.argv.slice(2),
) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      tab: { type: "string" },
      project: { type: "string" },
      reset: { type: "boolean" },
      list: { type: "boolean" },
      "dry-run": { type: "boolean" },
      help: { type: "boolean", short: "h" },
      session: { type: "string" },
      config: { type: "string" },
      machine: { type: "string" },
    },
  });
  if (values.help)
    return [
      usage + " [TAB_ID] [--project NAME | --reset] [--dry-run]",
      usage + " --list",
      "Omit the ID inside a local tab. For --machine LABEL, pass a tab ID or --list.",
      "By default the nearest matching directory determines the group for the whole tab.",
      "--project sets a group by name. --reset restores workspace grouping.",
    ].join("\n");
  const id = values.tab ?? positionals[0];
  if (
    positionals.length > 1 ||
    (values.tab !== undefined && positionals.length) ||
    (values.reset && values.project !== undefined) ||
    (values.list &&
      (id !== undefined ||
        values.project !== undefined ||
        values.reset ||
        values["dry-run"]))
  )
    throw new Error("Conflicting options. Use --help for usage.");
  const { file, panes, tasks, match, current } = connect(
    values.session,
    values.config,
    values.machine,
  );
  const saved = tabGroups(file, panes, true);
  const byTab = Map.groupBy(panes, (p) => p.tab_id);
  const labels = new Map(tasks.map((t) => [t.tabId, t]));
  const names = new Map(
    [...tasks.map((t) => t.project), ...saved.values()].map((n) => [
      n.toLowerCase(),
      n,
    ]),
  );
  const suggest = (group: TabPane[]) =>
    directoryProject(
      group,
      (part) => match(part) ?? names.get(part.toLowerCase()),
    );
  if (values.list) {
    const rows = ["TAB\tGROUP\tDIRECTORY MATCH\tTASK"];
    for (const [tab, group] of byTab) {
      const t = labels.get(tab);
      rows.push(
        [
          tab,
          saved.get(tab) ?? t?.project ?? "-",
          suggest(group) ?? "-",
          t?.title ?? "",
        ]
          .map(displayName)
          .join("\t"),
      );
    }
    return rows.join("\n");
  }
  const tab = id ?? current;
  if (!tab || !byTab.has(tab))
    throw new Error("Tab not found. Use --list and pass a tab ID.");
  const target = byTab.get(tab)!;
  const requested =
    values.project === undefined ? undefined : displayName(values.project);
  if (requested === "") throw new Error("Provide a project name.");
  let project: string | undefined;
  if (requested) {
    const key = requested.toLowerCase();
    const configured = match(requested);
    project =
      names.get(key) ??
      (configured?.toLowerCase() === key ? configured : requested);
  } else if (!values.reset) {
    project = suggest(target);
  }
  if (!values.reset && !project)
    throw new Error(
      "No single directory match for this tab. Choose a group with --project NAME.",
    );
  if (!values["dry-run"]) setTabGroup(file, panes, tab, project);
  const name = project ?? labels.get(tab)?.project ?? "workspace label";
  return (
    (values["dry-run"] ? "Preview  " : "") +
    displayName(tab) +
    " → " +
    displayName(name) +
    (values.reset ? " (workspace rule)" : "")
  );
}
