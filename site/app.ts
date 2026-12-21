import type { Task } from "../src/model.mts";
import type { View } from "../src/views.mts";
declare const tasks: Pick<
  Task,
  | "title"
  | "project"
  | "machine"
  | "label"
  | "agent"
  | "state"
  | "paneId"
  | "active"
  | "color"
>[];
const root = document.querySelector<HTMLElement>("#screen")!;
const list = document.querySelector<HTMLElement>("#list")!;
declare const quotas: string[][];
const favorites = new Set<string>();
const sections = {
  all: new Set(["Orbit"]),
  needs: new Set<string>(),
  running: new Set<string>(),
  starred: new Set<string>(),
};
let view: View = "all";
let showLimits = true;
let details = true,
  disconnected = false,
  active = tasks.find((t) => t.active)!.paneId;
const offline = (t: (typeof tasks)[number]) =>
  disconnected && t.machine === "Studio";
const urgent = (t: (typeof tasks)[number]) =>
  !offline(t) && ["blocked", "done"].includes(t.state[0]);
const running = (t: (typeof tasks)[number]) =>
  !offline(t) && t.state[0] === "working";
const visible = (t: (typeof tasks)[number]) =>
  view === "all" ||
  (view === "starred"
    ? favorites.has(t.paneId)
    : view === "running"
      ? running(t)
      : urgent(t));
const groups = () => [...new Set(tasks.filter(visible).map((t) => t.project))];
const expanded = () => sections[view];
function toggleStar(task: (typeof tasks)[number]) {
  if (offline(task)) return;
  if (!favorites.delete(task.paneId)) favorites.add(task.paneId);
  render();
  document.getElementById("result")!.textContent =
    (favorites.has(task.paneId) ? "Starred · " : "Star removed · ") +
    task.title;
}
function render() {
  const focused = root.contains(document.activeElement)
    ? document.activeElement?.id
    : undefined;
  list.replaceChildren();
  const panel = document.getElementById("limits")!;
  panel.hidden = !showLimits;
  document
    .getElementById("usage")!
    .setAttribute("aria-pressed", String(showLimits));
  if (!panel.childNodes.length)
    for (const row of quotas) {
      const line = document.createElement("div");
      for (const value of row) {
        const span = document.createElement("span");
        span.textContent = value;
        if (parseInt(value) <= 25 && value.endsWith("%"))
          span.className = "low";
        line.append(span);
      }
      panel.append(line);
    }
  document.getElementById("all")!.textContent = "All " + tasks.length;
  document.getElementById("running")!.textContent =
    "Running " + tasks.filter(running).length;
  document.getElementById("starred")!.textContent = "★ " + favorites.size;
  document.querySelector("#needs")!.textContent =
    "Needs you " + tasks.filter(urgent).length;
  document.querySelector("#total")!.textContent = disconnected
    ? tasks.filter((t) => !offline(t)).length + "/" + tasks.length + " live"
    : tasks.length + " tasks";
  document.querySelector("#connection")!.textContent = disconnected
    ? "Studio offline"
    : "2 machines online";
  document.querySelector("#toggle")!.textContent = disconnected
    ? "Reconnect Studio"
    : "Disconnect Studio";
  for (const project of groups()) {
    const opened = expanded().has(project);
    const projectRows = tasks.filter((t) => t.project === project);
    const rows = projectRows
      .filter(visible)
      .sort((a, b) => Number(offline(a)) - Number(offline(b)));
    const button = document.createElement("button");
    button.id = "project-" + project;
    const header = document.createElement("div");
    header.className = "project";
    button.className = "heading";
    button.setAttribute("aria-expanded", String(opened));
    button.style.color = "#" + rows[0].color;
    const count =
      view !== "all" ? rows.length + "/" + projectRows.length : rows.length;
    button.textContent = (opened ? "▾ " : "▸ ") + project + " (" + count + ")";
    const add = document.createElement("button");
    add.className = "add";
    add.id = "add-" + project;
    add.textContent = "+";
    add.setAttribute("aria-label", "New terminal in " + project);
    const tip = document.createElement("span");
    tip.id = "shortcut-" + project;
    tip.setAttribute("role", "tooltip");
    tip.textContent = "New terminal [+]";
    add.setAttribute("aria-describedby", tip.id);
    add.append(tip);
    add.disabled = rows.every(offline);
    function createOn(machine?: string) {
      if (machine === "Studio" && disconnected) return;
      const available = projectRows.filter(
        (t) => !offline(t) && (!machine || machine === t.machine),
      );
      const anchor = available.find((t) => t.paneId === active) ?? available[0];
      if (!anchor && !machine) return;
      const target = machine ?? anchor.machine;
      const id = "p" + (tasks.length + 1);
      tasks.push({
        ...(anchor ?? projectRows[0]),
        machine: target,
        label: anchor?.label ?? project,
        paneId: id,
        title: "Terminal " + (tasks.length + 1),
        agent: "",
        state: ["shell", "No agent", "·", "b6cbd7"],
      });
      active = id;
      sections.all.add(project);
      filter("all");
      const created = document.getElementById(id)!;
      list.scrollTop +=
        created.getBoundingClientRect().top -
        list.getBoundingClientRect().top -
        list.clientHeight / 2;
      created.focus({ preventScroll: true });
      document.getElementById("result")!.textContent =
        "New demo terminal · " + project + " · " + target;
    }
    add.onclick = () => createOn();
    const choose = document.createElement("button");
    choose.id = "choose-" + project;
    choose.className = "choose";
    choose.textContent = "@";
    choose.title = "Choose machine [@]";
    choose.setAttribute("aria-label", "Choose machine for " + project);
    choose.setAttribute("aria-expanded", "false");
    choose.onclick = () => {
      const open = choose.getAttribute("aria-expanded") === "true";
      closeChooser();
      if (open) return;
      const menu = document.createElement("div");
      menu.className = "destinations";
      menu.setAttribute("role", "group");
      menu.setAttribute("aria-label", "New terminal in " + project);
      choose.setAttribute("aria-expanded", "true");
      for (const [index, machine] of ["Desk", "Studio"].entries()) {
        const option = document.createElement("button");
        option.id = "machine-" + machine;
        option.disabled = disconnected && machine === "Studio";
        option.textContent =
          index + 1 + " " + machine + (option.disabled ? " offline" : "");
        option.onclick = () => createOn(machine);
        menu.append(option);
      }
      header.after(menu);
      menu.querySelector<HTMLButtonElement>("button")?.focus();
    };
    header.append(button, add, choose);
    for (const status of ["blocked", "done", "working", "idle", "shell"]) {
      const matching = rows.filter((t) => !offline(t) && t.state[0] === status);
      if (
        !matching.length ||
        (!expanded().size && view === "all" ? false : !urgent(matching[0]))
      )
        continue;
      const badge = document.createElement("span");
      badge.textContent = matching[0].state[2] + " " + matching.length;
      badge.style.color = "#" + matching[0].state[3];
      header.append(badge);
    }
    button.onclick = () => {
      if (opened) expanded().delete(project);
      else expanded().add(project);
      render();
    };
    list.append(header);
    if (!opened) continue;
    for (const task of rows) {
      const line = document.createElement("div");
      line.className = "task";
      const star = document.createElement("button");
      const starred = favorites.has(task.paneId);
      star.id = "star-" + task.paneId;
      star.className = "star";
      star.textContent = starred ? "★" : "☆";
      star.title = starred ? "Unstar session [s]" : "Star session [s]";
      star.setAttribute("aria-label", "Star " + task.title);
      star.setAttribute("aria-pressed", String(starred));
      star.disabled = offline(task);
      star.onclick = () => toggleStar(task);
      const b = document.createElement("button");
      b.id = task.paneId;
      b.className = "row";
      b.disabled = offline(task);
      b.setAttribute(
        "aria-pressed",
        String(!b.disabled && active === task.paneId),
      );
      const [_, state, icon, tone] = b.disabled
        ? ["", "Offline", "–", "b6cbd7"]
        : task.state;
      const symbol = document.createElement("span"),
        title = document.createElement("span"),
        hint = document.createElement("span");
      symbol.style.color = hint.style.color = "#" + tone;
      symbol.textContent = icon;
      title.textContent = task.title;
      hint.textContent = details
        ? state
        : task.machine + (b.disabled ? " offline" : "");
      b.append(symbol, title, hint);
      if (details) {
        const info = document.createElement("small");
        info.textContent = [task.machine, task.label, task.agent]
          .filter(Boolean)
          .join(" · ");
        b.append(info);
      }
      b.onclick = () => {
        active = task.paneId;
        render();
        document.querySelector("#result")!.textContent =
          task.machine + " · " + task.title;
      };
      line.append(star, b);
      list.append(line);
    }
  }
  if (view === "starred" && !favorites.size) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent =
      "No starred sessions. Click ☆ beside a task in All to add it here.";
    list.append(empty);
  }
  if (focused)
    (document.getElementById(focused) ?? root).focus({ preventScroll: true });
  for (const id of ["all", "needs", "running", "starred"])
    document
      .getElementById(id)!
      .setAttribute("aria-pressed", String(view === id));
  document
    .querySelector("#details")!
    .setAttribute("aria-pressed", String(details));
}
function closeChooser() {
  const button = list.querySelector<HTMLButtonElement>(
    '.choose[aria-expanded="true"]',
  );
  list.querySelector(".destinations")?.remove();
  button?.setAttribute("aria-expanded", "false");
  return button;
}
function filter(value: View) {
  view = value;
  if (view !== "all") groups().forEach((g) => expanded().add(g));
  list.scrollTop = 0;
  render();
}
const actions: Record<string, () => void> = {
  x: () => {
    disconnected = !disconnected;
    document.querySelector("#result")!.textContent = disconnected
      ? "Desk jobs are still available."
      : "Studio reconnected.";
    if (view !== "all") filter(view);
    else render();
  },
  f: () => filter(view === "needs" ? "all" : "needs"),
  g: () => filter(view === "running" ? "all" : "running"),
  S: () => filter(view === "starred" ? "all" : "starred"),
  s: () => {
    const focused = document.activeElement;
    if (focused?.closest(".project")) return;
    const id = focused?.closest(".task")?.querySelector(".row")?.id ?? active;
    const target = tasks.find((t) => t.paneId === id && visible(t));
    if (target) toggleStar(target);
  },
  a: () => filter("all"),
  "@": () => {
    const current = document.activeElement;
    const id = current?.closest(".task")?.querySelector(".row")?.id ?? active;
    const project = tasks.find((t) => t.paneId === id)?.project;
    const button =
      current
        ?.closest(".project")
        ?.querySelector<HTMLButtonElement>(".choose") ??
      document.getElementById("choose-" + project);
    button?.click();
  },
  u: () => {
    showLimits = !showLimits;
    render();
  },
  "+": () => {
    const heading = document.activeElement?.closest(".project");
    heading?.querySelector<HTMLButtonElement>(".add")?.click();
  },
  d: () => {
    details = !details;
    render();
  },
  c: () => {
    expanded().clear();
    render();
  },
  o: () => {
    groups().forEach((g) => expanded().add(g));
    render();
  },
};
for (const id of ["all", "needs", "running", "starred"] as const)
  document.getElementById(id)!.onclick = () => filter(id);
for (const button of root.querySelectorAll<HTMLButtonElement>("[data-key]"))
  button.onclick = actions[button.dataset.key!];
root.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
  const key = event.key === "S" ? "S" : event.key.toLowerCase();
  if (list.querySelector(".destinations")) {
    if (key === "escape" || key === "@") closeChooser()?.focus();
    else if (key === "1" || key === "2")
      document
        .getElementById(key === "1" ? "machine-Desk" : "machine-Studio")
        ?.click();
    else return;
    event.preventDefault();
    return;
  }
  if (Object.hasOwn(actions, key)) {
    event.preventDefault();
    actions[key]();
  }
});
const copy = document.querySelector<HTMLButtonElement>("#copy")!;
copy.onclick = async () => {
  const code = document.querySelector("pre")!;
  try {
    await navigator.clipboard.writeText(code.innerText);
    copy.textContent = "Copied ✓";
  } catch {
    window.getSelection()?.selectAllChildren(code);
    copy.textContent = "Select & copy";
  }
};
render();
