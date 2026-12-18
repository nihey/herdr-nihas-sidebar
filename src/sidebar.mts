import { ProjectRemoval } from "./project-removal.mts";
import { action, field, groupsOf, ink, states, type Task } from "./model.mts";
export function sidebar(
  source: {
    read: () => Task[];
    focus: (t: Task) => void;
    pinned?: ReadonlyMap<string, number>;
    hiddenFile?: string;
  },
  demo: boolean,
) {
  const { stdin, stdout } = process;
  const slate = "2c3e50",
    dark = "213243",
    bar = "253747",
    focus = "385870";
  const sky = "89d3ff",
    white = "eeffff",
    muted = "b6cbd7",
    yellow = "f7ca18";
  const expanded = new Set<string>();
  const attentionGroups = new Set<string>();
  const projects = new Map(source.pinned);
  const removal = new ProjectRemoval(source.hiddenFile);
  let opened = expanded;
  let items: Task[] = [],
    needs = false,
    details = true,
    initialized = false;
  let stopped = false;
  let selected = "",
    scroll = 0,
    issue = "";
  type Row = {
    key: string;
    text: string;
    task?: Task;
    project?: string;
    empty?: string;
  };
  let rows: Row[] = [];

  function read() {
    try {
      items = source.read();
      removal.refresh(items);
      for (const t of items) projects.set(t.project, t.rank);
      issue = "";
      if (!initialized && items.length) {
        const current = items.find((t) => t.active);
        opened.add((current || items[0]).project);
        initialized = true;
      }
    } catch {
      items = [];
      issue = "Waiting for Herdr…";
    }
    draw();
  }

  function draw() {
    const w = stdout.columns,
      h = stdout.rows;
    if (w < 30 || h < 10) {
      removal.pending = undefined;
      rows = [];
      stdout.write("\x1b[H\x1b[2JResize sidebar to 30 × 10");
      return;
    }
    const urgent = items.filter(action);
    const groups = groupsOf(items, needs, issue ? undefined : projects);
    const folded = !groups.some(
      ([name, tasks]) => tasks.length && opened.has(name),
    );
    const label = (s: string, c = white, bg = slate) =>
      ink(field(s, w), c, false, bg);
    const brand = demo ? " Projects · demo" : " Projects";
    const total = items.length + (items.length === 1 ? " task  " : " tasks  ");
    const all = " All " + items.length + " ",
      attention = " Needs you " + urgent.length + " ";
    const filter = (s: string, on: boolean) =>
      ink(s, on ? dark : muted, on, on ? sky : bar);
    const frame = [
      ink(brand, yellow, true, dark) +
        ink(total.padStart(w - brand.length), muted, false, dark),
      ink(" ", white, false, bar) +
        filter(all, !needs) +
        ink(" ", white, false, bar) +
        filter(attention, needs) +
        ink(
          " ".repeat(Math.max(0, w - 2 - all.length - attention.length)),
          white,
          false,
          bar,
        ),
      label("", muted, dark),
    ];
    rows = [];
    for (const [project, tasks] of groups) {
      const open = opened.has(project);
      const key = "project:" + project;
      const bg = key === selected ? focus : dark;
      if (!tasks.length) {
        if (removal.hidden.has(project)) continue;
        const name = field(project, w - 7).trimEnd();
        rows.push({
          key,
          empty: project,
          text: label(`   ${name} (0)`, muted, bg),
        });
        continue;
      }
      const matrix = folded && w >= 42 && !needs;
      const badges = states.flatMap((state) => {
        const n = tasks.filter((t) => t.state === state).length;
        return (matrix && state[0] !== "unknown") ||
          (n && (state[0] === "blocked" || state[0] === "done"))
          ? [{ n, state }]
          : [];
      });
      const summary = badges
        .map(({ n, state }) =>
          ink(
            n
              ? " " + state[2] + (n > 99 ? "++" : String(n).padStart(2))
              : "    ",
            state[3],
            true,
            bg,
          ),
        )
        .join("");
      const prefix = open ? " ▾ " : " ▸ ";
      const count = needs
        ? ` (${tasks.length}/${items.filter((t) => t.project === project).length})`
        : ` (${tasks.length})`;
      const space = w - 4 - badges.length * 4;
      rows.push({
        key,
        project,
        text:
          ink(prefix, muted, false, bg) +
          ink(field(project + count, space), tasks[0].color, true, bg) +
          summary +
          ink(" ", white, true, bg),
      });
      if (!open) continue;
      for (const t of tasks) {
        const active = t.active || t.paneId === selected;
        const bg = active ? focus : slate;
        const [, state, icon, tone] = t.state;
        const agent = t.agent.charAt(0).toUpperCase() + t.agent.slice(1);
        const hint = details
          ? state
          : w >= 39
            ? field(agent, 10).trimEnd()
            : "";
        const lead =
          ink(t.active ? "▌  " : "   ", sky, true, bg) +
          ink(icon + " ", tone, true, bg);
        const name = t.title;
        const text =
          lead +
          ink(
            field(name, w - hint.length - 7),
            white,
            active || action(t),
            bg,
          ) +
          ink(" " + hint + " ", details ? tone : muted, false, bg);
        rows.push({ key: t.paneId, task: t, text });
        if (details)
          rows.push({
            key: t.paneId,
            task: t,
            text: label(
              "     " + [t.label, agent].filter(Boolean).join(" · "),
              muted,
              bg,
            ),
          });
      }
    }
    if (!rows.length)
      rows.push({
        key: "",
        text: label(
          "  " + (issue || (needs ? "No tasks need you" : "No tasks")),
        ),
      });
    const capacity = h - frame.length - 2;
    if (selected && !rows.some((r) => r.key === selected)) selected = "";
    scroll = Math.max(0, Math.min(scroll, rows.length - capacity));
    const page = rows.slice(scroll, scroll + capacity);
    const empty = page.find((r) => r.key === selected)?.empty;
    if (removal.pending !== empty) removal.pending = undefined;
    frame.push(...page.map((r) => r.text));
    while (frame.length < h - 2) frame.push(label(""));
    const range =
      rows.length > capacity
        ? `  ${scroll + 1}–${scroll + page.length} of ${rows.length}`
        : "";
    const prompt = removal.pending;
    const message = issue || removal.message;
    frame.push(
      label(
        prompt
          ? " Remove " + prompt + "?"
          : message
            ? " " + message
            : range || " × Input  ✓ Review  ◐ Run  ○ Idle  · Shell",
        prompt ? yellow : muted,
        dark,
      ),
      label(
        prompt
          ? " y remove   n/Esc cancel"
          : empty
            ? " Del remove   Esc deselect"
            : w >= 40
              ? " f filter   d details   c fold   o open"
              : " f filter  d detail  c fold",
        prompt ? white : muted,
        bar,
      ),
    );
    stdout.write(
      "\x1b[?25l" +
        frame.map((s, i) => `\x1b[${i + 1};1H${s}`).join("") +
        "\x1b[0m",
    );
  }

  function toggle(name: string) {
    if (opened.has(name)) opened.delete(name);
    else opened.add(name);
  }
  function activate(row?: Row) {
    if (!row) return;
    if (row.empty) selected = row.key;
    else if (row.project) toggle(row.project);
    else if (row.task) {
      const t = row.task;
      try {
        source.focus(t);
        selected = "";
        read();
      } catch {
        issue = "Task unavailable. Refresh with r.";
      }
    }
  }
  function filter(on: boolean) {
    needs = on;
    opened = needs ? attentionGroups : expanded;
    if (needs)
      for (const task of items.filter(action)) opened.add(task.project);
    scroll = 0;
    selected = "";
  }
  function move(direction: number) {
    const index = rows.findIndex((r) => r.key === selected);
    let next = index === -1 ? scroll : index + direction;
    while (rows[next]?.key === selected && next >= 0 && next < rows.length)
      next += direction;
    if (!rows[next]) return;
    selected = rows[next].key;
    scroll = Math.min(next, Math.max(scroll, next - (stdout.rows - 6)));
  }
  function input(data: string) {
    if (stopped) return;
    if (
      removal.handle(
        data,
        rows.find((r) => r.key === selected)?.empty,
        source.read,
      )
    ) {
      draw();
      return;
    }
    const mouse = /^\x1b\[<(\d+);(\d+);(\d+)M$/.exec(data);
    if (mouse) {
      const [, button, x, y] = mouse.map(Number);
      if (button === 64 || button === 65) scroll += button === 64 ? -3 : 3;
      const allEnd = 7 + String(items.length).length;
      if (button === 0 && y === 2 && x > 1 && x <= allEnd) filter(false);
      if (
        button === 0 &&
        y === 2 &&
        x > allEnd + 1 &&
        x <= allEnd + 13 + String(items.filter(action).length).length
      )
        filter(true);
      if (button === 0 && y >= 4 && y <= stdout.rows - 2) {
        selected = "";
        activate(rows[scroll + y - 4]);
      }
    } else
      switch (data) {
        case "f":
          filter(!needs);
          break;
        case "d":
          details = !details;
          scroll = 0;
          break;
        case "o":
          for (const t of items) opened.add(t.project);
          scroll = 0;
          break;
        case "c":
          opened.clear();
          scroll = 0;
          selected = "";
          break;
        case "j":
        case "\x1b[B":
          move(1);
          break;
        case "k":
        case "\x1b[A":
          move(-1);
          break;
        case " ":
        case "\r":
          activate(rows.find((r) => r.key === selected));
          break;
        case "r":
          read();
          return;
        case "\x1b":
          selected = "";
          break;
        case "q":
        case "\x03":
          close();
          return;
      }
    draw();
  }
  function close() {
    stopped = true;
    stdout.write("\x1b[?1006l\x1b[?1000l\x1b[?25h\x1b[0m\x1b[?1049l");
    stdin.setRawMode(false);
    stdin.off("data", onData);
    stdin.pause();
    process.off("SIGTERM", close);
    process.off("SIGINT", close);
    clearInterval(timer);
    stdout.off("resize", draw);
  }
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("A terminal is required");
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdout.write("\x1b[?1049h\x1b[?1000h\x1b[?1006h");
  // tmux can deliver the mouse press and release in the same read.
  function onData(chunk: string) {
    for (const entry of chunk.match(
      /\x1b\[<\d+;\d+;\d+[Mm]|\x1b\[(?:[AB]|3~)|./gs,
    ) || [])
      input(entry);
  }
  stdin.on("data", onData);
  process.once("SIGTERM", close);
  process.once("SIGINT", close);
  stdout.on("resize", draw);
  read();
  const timer = setInterval(read, 2500);
}
