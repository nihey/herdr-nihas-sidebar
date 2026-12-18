import type { Task } from "../src/model.mts";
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
const all = new Set(["Orbit"]);
const needs = new Set<string>();
let filtering = false,
  details = true,
  disconnected = false,
  active = tasks.find((t) => t.active)!.paneId;
const offline = (t: (typeof tasks)[number]) =>
  disconnected && t.machine === "Studio";
const urgent = (t: (typeof tasks)[number]) =>
  !offline(t) && ["blocked", "done"].includes(t.state[0]);
const groups = () => [
  ...new Set(
    tasks.filter((t) => !filtering || urgent(t)).map((t) => t.project),
  ),
];
const expanded = () => (filtering ? needs : all);
function render() {
  const focused = root.contains(document.activeElement)
    ? document.activeElement?.id
    : undefined;
  list.replaceChildren();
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
      .filter((t) => !filtering || urgent(t))
      .sort((a, b) => Number(offline(a)) - Number(offline(b)));
    const button = document.createElement("button");
    button.id = "project-" + project;
    button.className = "project";
    button.setAttribute("aria-expanded", String(opened));
    button.style.color = "#" + rows[0].color;
    const count = filtering
      ? rows.length + "/" + projectRows.length
      : rows.length;
    button.textContent = (opened ? "▾ " : "▸ ") + project + " (" + count + ")";
    for (const status of ["blocked", "done", "working", "idle", "shell"]) {
      const matching = rows.filter((t) => !offline(t) && t.state[0] === status);
      if (
        !matching.length ||
        (!expanded().size && !filtering ? false : !urgent(matching[0]))
      )
        continue;
      const badge = document.createElement("span");
      badge.textContent = matching[0].state[2] + " " + matching.length;
      badge.style.color = "#" + matching[0].state[3];
      button.append(badge);
    }
    button.onclick = () => {
      if (opened) expanded().delete(project);
      else expanded().add(project);
      render();
    };
    list.append(button);
    if (!opened) continue;
    for (const task of rows) {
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
      list.append(b);
    }
  }
  if (focused)
    (document.getElementById(focused) ?? root).focus({ preventScroll: true });
  document
    .querySelector("#all")!
    .setAttribute("aria-pressed", String(!filtering));
  document
    .querySelector("#needs")!
    .setAttribute("aria-pressed", String(filtering));
  document
    .querySelector("#details")!
    .setAttribute("aria-pressed", String(details));
}
function filter(value: boolean) {
  filtering = value;
  if (value) groups().forEach((g) => needs.add(g));
  list.scrollTop = 0;
  render();
}
const actions: Record<string, () => void> = {
  x: () => {
    disconnected = !disconnected;
    document.querySelector("#result")!.textContent = disconnected
      ? "Desk jobs are still available."
      : "Studio reconnected.";
    if (filtering) filter(true);
    else render();
  },
  f: () => filter(!filtering),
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
document.querySelector<HTMLButtonElement>("#all")!.onclick = () =>
  filter(false);
document.querySelector<HTMLButtonElement>("#needs")!.onclick = () =>
  filter(true);
for (const button of root.querySelectorAll<HTMLButtonElement>("[data-key]"))
  button.onclick = actions[button.dataset.key!];
root.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
  const key = event.key.toLowerCase();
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
