import { filterTabs, matchesView, type View } from "./views.mts";
import { loadFavorites, setFavorite } from "./favorites.mts";
import { starSoundFor, type StarSound } from "./star-sounds.mts";
import { quotaRows, type Panel } from "./limits.mts";
import { projectTarget } from "./terminal.mts";
import { ProjectRemoval } from "./project-removal.mts";
import {
  action,
  field,
  groupsOf,
  ink,
  states,
  taskKey,
  type Task,
} from "./model.mts";
export function sidebar(
  source: {
    read: () => Task[];
    focus: (t: Task) => void | Promise<void>;
    poll?: (notify: () => void) => void;
    status?: () => string;
    verify?: () => Promise<Task[]>;
    toggleOffline?: () => void;
    create?: (
      project: string,
      anchor?: Task,
      destination?: string,
    ) => void | Promise<void>;
    destinations?: () => { label: string; online: boolean }[];
    limits?: (notify: () => void, manual: boolean) => Panel;
    showLimits?: boolean;
    art?: string[];
    pinned?: ReadonlyMap<string, number>;
    hiddenFile?: string;
    favoritesFile?: string;
    starSound?: (cue: StarSound) => void;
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
  const sections = {
    all: expanded,
    needs: new Set<string>(),
    running: new Set<string>(),
    starred: new Set<string>(),
  };
  let view: View = "all";
  let showLimits = source.showLimits ?? demo;
  const limitsVisible = () =>
    showLimits && stdout.columns >= 30 && stdout.rows >= 16;
  let wasVisible = false;
  let artwork = false;
  let capacity = 0;
  let limits: Panel = {};
  const projects = new Map(source.pinned);
  const removal = new ProjectRemoval(source.hiddenFile);
  const favoritesFile = demo ? undefined : source.favoritesFile;
  const sound = demo ? undefined : source.starSound;
  let soundMuted = false;
  let favorites = new Set<string>();
  const favoriteKey = (t: Task) => (demo ? taskKey(t) : t.favoriteId);
  let opened = expanded;
  let items: Task[] = [],
    details = true,
    initialized = false;
  let stopped = false;
  let selected = "",
    scroll = 0,
    issue = "",
    busy = "";
  type Row = {
    key: string;
    text: string;
    task?: Task;
    project?: string;
    empty?: string;
    plus?: { column: number; blank: number };
    pickerAt?: number;
    star?: boolean;
  };
  let rows: Row[] = [];
  type Choice = { label: string; anchor?: Task };
  let picker:
    | { project: string; choices: Choice[]; index: number; offset: number }
    | undefined;
  let hover: { key: string; x: number; y: number } | undefined;
  let hoverTimer: NodeJS.Timeout | undefined;

  function rowAt(y: number) {
    if (y >= 4 && y < 4 + capacity) return rows[scroll + y - 4];
  }
  function onPlus(row: Row | undefined, x: number) {
    return row?.plus && Math.abs(x - row.plus.column) <= 1;
  }
  function onStar(row: Row | undefined, x: number) {
    return row?.star && (x === 2 || x === 3);
  }
  function onPicker(row: Row | undefined, x: number) {
    return (
      row?.pickerAt !== undefined &&
      (x === row.pickerAt || x === row.pickerAt + 1)
    );
  }
  function clearHover() {
    clearTimeout(hoverTimer);
    hover = undefined;
  }
  function pointAt(x: number, y: number) {
    const row = rowAt(y);
    const hit =
      onPlus(row, x) || onStar(row, x) || onPicker(row, x) ? row : undefined;
    if (!hover && !hit) return;
    const previous = hover?.key;
    const changedButton = hover && onPicker(row, hover.x) !== onPicker(row, x);
    clearHover();
    if (hit) {
      hover = { key: hit.key, x, y };
      // tmux stops forwarding motion when the pointer leaves this pane.
      hoverTimer = setTimeout(() => {
        clearHover();
        draw();
      }, 2500);
    }
    if (previous !== hit?.key || changedButton) draw();
  }

  function refresh(manual = false) {
    issue = "";
    updateLimits(manual);
    if (source.poll) source.poll(read);
    else read();
  }

  function updateLimits(manual = false) {
    const visible = limitsVisible();
    const justShown = visible && !wasVisible;
    wasVisible = visible;
    if (!stopped && visible && source.limits)
      limits = source.limits(() => {
        updateLimits();
        draw();
      }, manual || justShown);
  }

  function resize() {
    if (limitsVisible() !== wasVisible) updateLimits();
    draw();
  }
  function markFavorites(tasks: Task[]) {
    return tasks.map((t) => {
      const id = favoriteKey(t);
      const starred = !!id && favorites.has(id);
      return starred === !!t.starred ? t : { ...t, starred };
    });
  }
  function toggleFavorite(task?: Task) {
    const id = task && favoriteKey(task);
    if (!task || !id || task.offline) {
      issue = task?.offline ? "Machine offline" : "Select a session to star";
      return;
    }
    try {
      if (favoritesFile)
        favorites = setFavorite(favoritesFile, id, !task.starred);
      else if (task.starred) favorites.delete(id);
      else favorites.add(id);
      items = markFavorites(items);
      if (view !== "starred")
        issue = task.starred ? "Star removed" : "Starred · S to view";
    } catch {
      issue = "Cannot save favorites";
    }
  }
  function read() {
    if (stopped) return;
    try {
      const previous = new Set(
        items.filter((t) => matchesView(t, view)).map((t) => t.project),
      );
      if (favoritesFile) {
        try {
          favorites = loadFavorites(favoritesFile);
        } catch {
          issue = "Cannot read favorites";
        }
      }
      const next = markFavorites(source.read());
      if (sound && !soundMuted) {
        const cue = starSoundFor(items, next);
        if (cue) sound(cue);
      }
      items = next;
      // A machine can finish connecting while the menu is open. Fill a
      // missing target, but never redirect a selection to another terminal.
      if (picker) {
        const { project, choices } = picker;
        for (const choice of choices) {
          const prior = choice.anchor;
          if (!prior) choice.anchor = targetOn(project, choice.label);
          else if (prior.offline) {
            choice.anchor =
              items.find(
                (t) => t.project === project && taskKey(t) === taskKey(prior),
              ) ?? prior;
          }
        }
      }
      removal.refresh(items);
      for (const t of items) projects.set(t.project, t.rank);
      if (view !== "all")
        for (const t of items.filter((t) => matchesView(t, view)))
          if (!previous.has(t.project)) opened.add(t.project);
      if (!initialized && items.length) {
        const current = items.find((t) => t.active);
        expanded.add((current || items[0]).project);
        initialized = true;
      }
    } catch {
      items = [];
      issue = "Waiting for Herdr…";
    }
    draw();
  }

  function draw() {
    if (stopped) return;
    const w = stdout.columns,
      h = stdout.rows;
    if (w < 30 || h < 10) {
      clearHover();
      picker = undefined;
      removal.pending = undefined;
      rows = [];
      stdout.write("\x1b[H\x1b[2JResize sidebar to 30 × 10");
      return;
    }
    const hosts = source.destinations?.() ?? [];
    const canPick = hosts.length > 1 && !!source.create;
    if (picker) {
      const { project, choices, index } = picker;
      const size = h - 5;
      picker.offset = Math.max(
        0,
        Math.min(
          choices.length - size,
          index,
          Math.max(picker.offset, index - size + 1),
        ),
      );
      const lines = [
        ink(field(" New terminal", w), yellow, true, dark),
        ink(field(" " + project, w), white, true, dark),
        ink(field(" Choose machine", w), muted, false, bar),
      ];
      for (const [i, choice] of choices.entries()) {
        if (i < picker.offset || i >= picker.offset + size) continue;
        const online =
          !choice.anchor?.offline &&
          hosts.some((h) => h.label === choice.label && h.online);
        const bg = i === index ? focus : slate;
        const prefix =
          (i === index ? " › " : "   ") + (i < 9 ? String(i + 1) + " " : "  ");
        const target = online
          ? (choice.anchor?.label ?? "New workspace")
          : "Offline";
        lines.push(
          ink(
            field(prefix + choice.label + " · " + target, w),
            online ? white : muted,
            i === index,
            bg,
          ),
        );
      }
      while (lines.length < h - 2)
        lines.push(ink(" ".repeat(w), white, false, slate));
      lines.push(
        ink(
          field(" " + (issue || "↑↓ choose   Enter open"), w),
          issue ? yellow : muted,
          false,
          dark,
        ),
        ink(field(" Click or number · Esc back", w), white, false, bar),
      );
      paint(lines);
      return;
    }
    const groups = groupsOf(items, view, projects);
    const folded = !groups.some(
      ([name, tasks]) => tasks.length && opened.has(name),
    );
    const label = (s: string, c = white, bg = slate) =>
      ink(field(s, w), c, false, bg);
    const brand = demo ? " Projects · demo" : " Projects";
    const live = items.filter((t) => !t.offline).length;
    const total =
      live !== items.length
        ? live + "/" + items.length + " live  "
        : items.length + (items.length === 1 ? " task  " : " tasks  ");
    let tabLine = "",
      last = 0;
    for (const tab of filterTabs(items, w)) {
      const on = tab.view === view;
      const color =
        tab.view === "starred" && items.some((t) => t.starred) ? yellow : muted;
      tabLine +=
        ink(" ".repeat(tab.start - last - 1), white, false, bar) +
        ink(tab.text, on ? dark : color, on, on ? sky : bar);
      last = tab.end;
    }
    tabLine += ink(" ".repeat(w - last), white, false, bar);
    const frame = [
      ink(brand, yellow, true, dark) +
        ink(total.padStart(w - brand.length), muted, false, dark),
      tabLine,
      label(
        " " + (busy || source.status?.() || ""),
        busy ? yellow : muted,
        dark,
      ),
    ];
    rows = [];
    for (const [project, tasks] of groups) {
      const open = opened.has(project);
      const key = "project:" + project;
      const bg = key === selected ? focus : dark;
      if (!tasks.length && removal.hidden.has(project)) continue;
      const matrix = !!tasks.length && folded && w >= 42 && view === "all";
      const badges = states.flatMap((state) => {
        const n = tasks.filter((t) => !t.offline && t.state === state).length;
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
      const prefix = !tasks.length ? "   " : open ? " ▾ " : " ▸ ";
      const count =
        view !== "all"
          ? ` (${tasks.length}/${items.filter((t) => t.project === project).length})`
          : ` (${tasks.length})`;
      const space = w - 7 - badges.length * 4 - (canPick ? 2 : 0);
      const title =
        field(project, Math.max(2, space - count.length)).trimEnd() + count;
      const full = field(title, space);
      const blank = full.length - full.trimEnd().length;
      const available = !tasks.length || tasks.some((t) => !t.offline);
      rows.push({
        key,
        project,
        empty: tasks.length ? undefined : project,
        plus: available ? { column: 5 + space - blank, blank } : undefined,
        pickerAt: canPick ? 7 + space - blank : undefined,
        text:
          ink(prefix, muted, false, bg) +
          ink(full.trimEnd(), tasks[0]?.color ?? muted, !!tasks.length, bg) +
          ink(available ? " + " : "   ", sky, true, bg) +
          (canPick ? ink("@ ", sky, true, bg) : "") +
          ink(" ".repeat(blank), white, false, bg) +
          summary +
          ink(" ", white, true, bg),
      });
      if (!open) continue;
      for (const t of tasks) {
        const key = taskKey(t);
        const active = t.active || key === selected;
        const bg = active ? focus : slate;
        const [, state, icon, tone] = t.offline
          ? ["", "Offline", "–", "90a4b3"]
          : t.state;
        const agent = t.agent.charAt(0).toUpperCase() + t.agent.slice(1);
        const hint = details
          ? state
          : t.machine
            ? t.machine + (t.offline ? " offline" : "")
            : w >= 39
              ? field(agent, 10).trimEnd()
              : "";
        const star = !t.offline && !!favoriteKey(t);
        const lead =
          ink(t.active ? "▌" : " ", sky, true, bg) +
          ink(
            t.starred ? "★ " : star ? "☆ " : "  ",
            t.starred ? yellow : "7996aa",
            !!t.starred,
            bg,
          ) +
          ink(icon + " ", tone, true, bg);
        const name = t.title;
        const text =
          lead +
          ink(
            field(name, w - hint.length - 7),
            t.offline ? tone : white,
            active || action(t),
            bg,
          ) +
          ink(" " + hint + " ", details ? tone : muted, false, bg);
        rows.push({ key, task: t, text, star });
        if (details)
          rows.push({
            key,
            task: t,
            text: label(
              "     " + [t.machine, t.label, agent].filter(Boolean).join(" · "),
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
          "  " +
            (issue ||
              (view === "needs"
                ? "No tasks need you"
                : view === "running"
                  ? "No agents running"
                  : view === "starred"
                    ? "No starred sessions · a All"
                    : "No tasks")),
        ),
      });
    const quotas = limitsVisible() ? quotaRows(limits, w, ink, demo) : [];
    capacity = h - frame.length - quotas.length - 2;
    if (selected && !rows.some((r) => r.key === selected)) selected = "";
    scroll = Math.max(0, Math.min(scroll, rows.length - capacity));
    const page = rows.slice(scroll, scroll + capacity);
    const empty = page.find((r) => r.key === selected)?.empty;
    if (removal.pending !== empty) removal.pending = undefined;
    frame.push(...page.map((r) => r.text));
    if (hover) {
      const row = rowAt(hover.y);
      if (row?.key === hover.key && onPicker(row, hover.x)) {
        frame[2] = ink(field(" Choose machine [@]", w), sky, true, dark);
      } else if (row?.key === hover.key && onStar(row, hover.x)) {
        const hint = row.task?.starred
          ? " Unstar session [s]"
          : " Star session [s]";
        frame[2] = ink(field(hint, w), yellow, true, dark);
      } else if (!row?.plus || row.key !== hover.key || !onPlus(row, hover.x))
        clearHover();
      else {
        const hint = " New terminal [+] ";
        const { column, blank } = row.plus;
        const room = w - column - 1;
        const line = hover.y - 1;
        frame[line] += `\x1b[${column - 1}G` + ink(" + ", dark, true, sky);
        if (!row.pickerAt && room >= hint.length)
          frame[line] += ink(
            blank >= hint.length ? hint : field(hint, room),
            sky,
            true,
            dark,
          );
        else frame[2] = ink(field(hint, w), sky, true, dark);
      }
    }
    const art =
      artwork &&
      source.art &&
      w >= 38 &&
      capacity - page.length >= source.art.length
        ? source.art
        : [];
    while (frame.length < h - 2 - quotas.length - art.length)
      frame.push(label(""));
    const margin = Math.floor((w - 38) / 2);
    for (const line of art)
      frame.push(
        ink(" ".repeat(margin), white, false, slate) +
          line +
          ink(" ".repeat(w - 38 - margin), white, false, slate),
      );
    frame.push(...quotas);
    const range =
      rows.length > capacity
        ? `  ${scroll + 1}–${scroll + page.length} of ${rows.length}`
        : "";
    const prompt = removal.pending;
    const shortcuts = [
      ...(sound
        ? [
            " s star  S starred  f needs  g run  u limits  d info  c/o  m " +
              (soundMuted ? "unmute" : "mute"),
          ]
        : []),
      " s star  S starred  f needs  g run  u limits  d info  c/o",
      " s star  S ★  f needs  g run  u limits  d info",
      " s star  S ★  f needs  g run  u limits",
      " s star  S ★  f ask  g run  u",
    ].find((text) => text.length <= w)!;
    const message =
      issue ||
      removal.message ||
      (rows.find((r) => r.key === selected)?.project
        ? canPick
          ? "+ new terminal  @ machine"
          : "+ new terminal"
        : "");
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
            ? canPick
              ? " + tab  @ machine  Del remove"
              : " + terminal   Del remove"
            : shortcuts,
        prompt ? white : muted,
        bar,
      ),
    );
    paint(frame);
  }
  function paint(frame: string[]) {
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
      if (t.offline) issue = "Machine offline. Retrying…";
      else void focusTask(t);
    }
  }
  async function focusTask(t: Task) {
    busy = t.machine ? "Opening " + t.machine + "…" : "Opening task…";
    try {
      await source.focus(t);
      selected = "";
    } catch {
      issue = "Task unavailable. Refresh with r.";
    } finally {
      busy = "";
      read();
    }
  }
  async function confirmRemoval(key: string, name: string) {
    busy = "Checking all machines…";
    draw();
    let fresh: Task[] | undefined;
    try {
      fresh = await source.verify!();
    } catch {
      // ProjectRemoval handles a failed read by keeping the group.
    }
    if (!stopped && removal.pending === name)
      removal.handle(key, name, () => {
        if (!fresh) throw new Error("Unavailable");
        return fresh;
      });
    busy = "";
    read();
  }
  function filter(next: View) {
    view = next;
    opened = sections[view];
    if (view !== "all")
      for (const task of items.filter((t) => matchesView(t, view)))
        opened.add(task.project);
    scroll = 0;
    selected = "";
  }
  function targetOn(project: string, label: string) {
    return projectTarget(
      items.filter((t) => t.project === project && t.machine === label),
    );
  }
  function chooseMachine(row?: Row) {
    const hosts = source.destinations?.() ?? [];
    const task = row?.task ?? (!row ? items.find((t) => t.active) : undefined);
    const project = row?.project ?? task?.project;
    if (!project || hosts.length < 2 || !source.create) {
      issue = hosts.length < 2 ? "No other machines" : "Select a project first";
      return;
    }
    const choices = hosts.map(({ label }) => ({
      label,
      anchor: task?.machine === label ? task : targetOn(project, label),
    }));
    const preferred =
      task?.machine ??
      projectTarget(items.filter((t) => t.project === project))?.machine;
    picker = {
      project,
      choices,
      index: Math.max(
        0,
        choices.findIndex((c) => c.label === preferred),
      ),
      offset: 0,
    };
  }
  function pick(index: number) {
    if (!picker) return;
    const choice = picker.choices[index];
    if (!choice) return;
    if (
      !source
        .destinations?.()
        .some((h) => h.label === choice.label && h.online) ||
      choice.anchor?.offline
    ) {
      issue = "Machine offline";
      return;
    }
    const project = picker.project;
    picker = undefined;
    void create({ project }, choice);
  }
  async function create(
    row?: Pick<Row, "project" | "task">,
    destination?: Choice,
  ) {
    const project = row?.project ?? row?.task?.project;
    if (!project || !source.create) {
      issue = "Select a project first";
      return;
    }
    const group = items.filter((t) => t.project === project);
    const anchor = destination
      ? destination.anchor
      : (row?.task ?? projectTarget(group));
    if (anchor?.offline || (!destination && !anchor && group.length)) {
      issue = "Machine offline";
      return;
    }
    busy = destination
      ? "Opening on " + destination.label + "…"
      : "Opening terminal…";
    draw();
    try {
      if (!anchor && !destination) {
        const fresh = source.verify ? await source.verify() : source.read();
        if (fresh.some((t) => t.project === project))
          throw new Error("Project changed");
      }
      await source.create(project, anchor, destination?.label);
      filter("all");
      expanded.add(project);
      read();
      const index = rows.findIndex((r) => r.project === project);
      if (index >= 0) scroll = index;
    } catch {
      issue = "Check terminals before retrying.";
    } finally {
      busy = "";
      read();
    }
  }
  function move(direction: number) {
    const index = rows.findIndex((r) => r.key === selected);
    let next = index === -1 ? scroll : index + direction;
    while (rows[next]?.key === selected && next >= 0 && next < rows.length)
      next += direction;
    if (!rows[next]) return;
    selected = rows[next].key;
    scroll = Math.min(next, Math.max(scroll, next - capacity + 1));
  }
  function input(data: string) {
    if (stopped) return;
    const mouse = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])$/.exec(data);
    // Motion and releases are not commands, even during a confirmation.
    if (mouse?.[4] === "m") return;
    const [, button, x, y] = mouse?.map(Number) ?? [];
    if (mouse && (button & 32) !== 0) {
      if (!busy && !picker && !removal.pending && (button & 3) === 3)
        pointAt(x, y);
      return;
    }
    if (hover) clearHover();
    if (busy) {
      if (
        removal.pending &&
        (data === "n" || data === "N" || data === "\x1b")
      ) {
        removal.pending = undefined;
        removal.message = "Group kept.";
        draw();
      }
      return;
    }
    issue = "";
    if (picker) {
      if (["\x1b", "q", "@"].includes(data)) picker = undefined;
      else if (data === "\x03") return close();
      else if (data === "j" || data === "\x1b[B" || button === 65)
        picker.index = Math.min(picker.choices.length - 1, picker.index + 1);
      else if (data === "k" || data === "\x1b[A" || button === 64)
        picker.index = Math.max(0, picker.index - 1);
      else if (/^[1-9]$/.test(data)) pick(Number(data) - 1);
      else if (data === "\r" || data === " ") pick(picker.index);
      else if (button === 0 && y >= 4 && y <= stdout.rows - 2)
        pick(picker.offset + y - 4);
      draw();
      return;
    }
    if (removal.pending && source.verify && (data === "y" || data === "Y")) {
      void confirmRemoval(data, removal.pending);
      return;
    }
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
    if (mouse) {
      if (button === 64 || button === 65) scroll += button === 64 ? -3 : 3;
      if (button === 0 && y === 2) {
        const tab = filterTabs(items, stdout.columns).find(
          (t) => x >= t.start && x <= t.end,
        );
        if (tab) filter(tab.view);
      }
      const row = rowAt(y);
      if (button === 0 && row) {
        if (onPicker(row, x)) chooseMachine(row);
        else if (onStar(row, x)) toggleFavorite(row.task);
        else {
          selected = "";
          if (onPlus(row, x)) void create(row);
          else activate(row);
        }
      }
    } else
      switch (data) {
        case "f":
          filter(view === "needs" ? "all" : "needs");
          break;
        case "g":
          filter(view === "running" ? "all" : "running");
          break;
        case "S":
          filter(view === "starred" ? "all" : "starred");
          break;
        case "m":
          if (sound) {
            soundMuted = !soundMuted;
            issue = soundMuted ? "Star sounds off" : "Star sounds on";
          }
          break;
        case "s":
          toggleFavorite(
            selected
              ? rows
                  .slice(scroll, scroll + capacity)
                  .find((r) => r.key === selected)?.task
              : items.find((t) => t.active && matchesView(t, view)),
          );
          break;
        case "a":
          filter("all");
          break;
        case "+":
          void create(rows.find((r) => r.key === selected));
          break;
        case "@":
          chooseMachine(
            selected ? rows.find((r) => r.key === selected) : undefined,
          );
          break;
        case "u":
          showLimits = !showLimits;
          updateLimits();
          break;
        case "p":
          artwork = !artwork;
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
        case "x":
          if (!source.toggleOffline) return;
          source.toggleOffline();
          read();
          return;
        case "r":
          refresh(true);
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
    clearHover();
    clearTimeout(escapeTimer);
    stdout.write("\x1b[?1006l\x1b[?1003l\x1b[?25h\x1b[0m\x1b[?1049l");
    stdin.setRawMode(false);
    stdin.off("data", onData);
    stdin.pause();
    process.off("SIGTERM", close);
    process.off("SIGINT", close);
    clearInterval(timer);
    stdout.off("resize", resize);
  }
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("A terminal is required");
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdout.write("\x1b[?1049h\x1b[?1003h\x1b[?1006h");
  // A read can contain several mouse reports, or only part of one. Don't
  // interpret the leading Escape of a motion report as a cancellation.
  let partial = "";
  let escapeTimer: NodeJS.Timeout | undefined;
  function onData(chunk: string) {
    if (partial) {
      clearTimeout(escapeTimer);
      chunk = partial + chunk;
      partial = "";
    }
    const tail = /\x1b(?:\[(?:<[\d;]{0,24})?)?$/.exec(chunk);
    if (tail) {
      partial = tail[0];
      chunk = chunk.slice(0, tail.index);
      escapeTimer = setTimeout(() => {
        if (partial === "\x1b") input(partial);
        partial = "";
      }, 30);
    }
    for (const entry of chunk.match(
      /\x1b\[<\d+;\d+;\d+[Mm]|\x1b\[(?:[AB]|3~)|./gs,
    ) || [])
      input(entry);
  }
  stdin.on("data", onData);
  process.once("SIGTERM", close);
  process.once("SIGINT", close);
  stdout.on("resize", resize);
  if (source.poll) read();
  refresh();
  const timer = setInterval(refresh, 2500);
}
