import { configure, tasks, type Task, type Snapshot } from "./model.mts";

// This fixture also exercises the real snapshot conversion and ordering.
export function demo(): Task[] {
  const config = configure({
    projects: [
      { name: "Orbit", labels: ["orbit-api", "orbit-web"] },
      { name: "Beacon", labels: ["beacon", "beacon-cli"] },
      { name: "Atlas", labels: ["atlas"] },
      { name: "Workshop", labels: ["workshop"] },
    ],
  });
  const rows = [
    ["orbit-web", "Account menu", "Codex", "working"],
    ["orbit-api", "Retry timeouts", "Claude", "done"],
    ["orbit-api", "Choose a migration", "Codex", "blocked"],
    ["orbit-web", "Improve contrast", "Claude", "done"],
    ["orbit-api", "Local shell", "", ""],
    ["orbit-web", "Pricing page", "Codex", "idle"],
    ["beacon", "Search results", "Codex", "done"],
    ["beacon-cli", "Pick output format", "Claude", "blocked"],
    ["beacon-cli", "Update help text", "Codex", "working"],
    ["atlas", "Export routes", "Claude", "working"],
    ["atlas", "Map legend", "Codex", "idle"],
    ["workshop", "Release notes", "Codex", "done"],
  ];
  const snapshot: Snapshot = {
    focused_pane_id: "p0",
    workspaces: [],
    tabs: [],
    panes: [],
  };
  for (const [i, [label, title, agent, agent_status]] of rows.entries()) {
    if (!snapshot.workspaces.some((w) => w.label === label))
      snapshot.workspaces.push({ workspace_id: label, number: i + 1, label });
    snapshot.tabs.push({ tab_id: "t" + i, number: i + 1, label: title });
    snapshot.panes.push({
      pane_id: "p" + i,
      workspace_id: label,
      tab_id: "t" + i,
      agent,
      agent_status,
      terminal_title_stripped: title,
    });
  }
  return tasks(snapshot, config).map((task) => ({
    ...task,
    machine: ["orbit-api", "beacon-cli", "workshop"].includes(task.label)
      ? "Studio"
      : "Desk",
  }));
}

// Fictional remaining balances for the offline demo and walkthrough.
export const sampleLimits = {
  Codex: { "5h": { left: 0.82 }, "7d": { left: 0.61 } },
  Claude: { "5h": { left: 0.47 }, "7d": { left: 0.23 } },
  "Agy · Gemini": { "5h": { left: 0.93 }, "7d": { left: 0.76 } },
  "Agy · Claude/GPT": { "5h": { left: 0.65 }, "7d": { left: 0.52 } },
};
