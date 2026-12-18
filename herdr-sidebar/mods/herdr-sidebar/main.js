import { View, div } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import {
  spaces,
  panes,
  machines,
  layoutOptions,
  keys,
  props,
  theme,
  run,
  setAgentOrder,
} from "herdr";
import { projects, matches, newTab } from "./model.js";

const filters = [
  ["all", "All", "All"],
  ["attention", "Needs you", "You"],
  ["running", "Running", "Run"],
];
const states = {
  blocked: ["Input", "blocked"],
  done: ["Review", "done"],
  working: ["Working", "working"],
  idle: ["Idle", "idle"],
  shell: ["Shell", "dim"],
  offline: ["Offline", "muted"],
};
const snapshot = () =>
  projects(spaces(), panes(), machines(), props()?.projects);
const shortcut = (action) => {
  const key = keys().find((k) => k.section === "global" && k.action === action);
  return key
    ? "  ·  " +
        key.keys
          .split("-")
          .map((k) => k.charAt(0).toUpperCase() + k.slice(1))
          .join("+")
    : "";
};
const line = () => h_flex().items_center().flex_none().min_w(0);
const text = (label) => div().flex_1().min_w(0).truncate().child(label);
const button = (id, label, t) =>
  line()
    .id(id)
    .cursor_pointer()
    .rounded(6)
    .justify_center()
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .accessibility_label(label)
    .tooltip(label);

export default class Sidebar extends View {
  init() {
    this.filter = "all";
    this.folded = new Set();
    this.scroll = ScrollHandle.new();
    this.width = 364;
  }

  show(filter, cx) {
    this.filter = filter;
    this.scroll.scroll_to_item(0);
    cx.notify();
  }

  add(group, cx) {
    const args = newTab(group, snapshot());
    if (!args) return;
    this.folded.delete(group.name);
    this.show("all", cx);
    run("tab.new", args);
  }

  heading(group, count, t, tint) {
    const { name, rows, target } = group;
    const key = rows[0]?.space.id ?? target?.id ?? name;
    const folded = this.folded.has(name);
    const label =
      count === rows.length ? String(count) : count + "/" + rows.length;
    const add = target
      ? "New terminal in " +
        target.name +
        " · " +
        (target.machine ?? "Local") +
        (target.active ? shortcut("tab.new") : "")
      : "No machine available";
    return line()
      .h(36)
      .px(4)
      .gap(4)
      .child(
        button("fold-" + key, (folded ? "Expand " : "Fold ") + name, t)
          .flex_1()
          .h(30)
          .px(6)
          .gap(8)
          .text_color(tint)
          .on_click((_e, cx) => {
            if (folded) this.folded.delete(name);
            else this.folded.add(name);
            cx.notify();
          })
          .child(
            div()
              .w(11)
              .child(folded ? "▸" : "▾"),
          )
          .child(text(name).font_semibold().text_size(14))
          .child(div().text_color(t.muted).text_size(12).child(label)),
      )
      .child(
        target
          ? button("add-" + key, add, t)
              .size(28)
              .text_size(19)
              .text_color(tint)
              .on_click((_e, cx) => this.add(group, cx))
              .child("+")
          : div().w(28),
      );
  }

  task(row, t, compact, rail) {
    const { pane, space, state, title } = row;
    const [label, color] = states[state] ?? states.shell;
    const description = [
      space.machine ?? "Local",
      space.name,
      pane.program?.name,
    ]
      .filter(Boolean)
      .join("  ·  ");
    const dot = div().size(8).rounded(4).flex_none().bg(t[color]);
    const item = line()
      .id("task-" + pane.pane)
      .h(compact || rail ? 33 : 52)
      .gap(10)
      .px(10)
      .rounded(7)
      .bg(pane.focused ? t.selected : t.chrome)
      .tooltip(title + " · " + description + " · " + label)
      .when(state !== "offline", (el) =>
        el
          .cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .on_click(() => run("pane.focus", { pane: pane.pane })),
      );
    if (rail) return item.justify_center().child(dot);
    return item
      .child(dot)
      .child(
        v_flex()
          .flex_1()
          .min_w(0)
          .gap(2)
          .child(
            div()
              .truncate()
              .font_medium()
              .text_color(t.foreground)
              .child(title),
          )
          .when(!compact, (el) =>
            el.child(
              div()
                .truncate()
                .text_size(11.5)
                .text_color(t.dim)
                .child(description),
            ),
          ),
      )
      .child(
        div()
          .flex_none()
          .text_color(t[color])
          .text_size(11.5)
          .font_medium()
          .child(label),
      );
  }

  render() {
    const t = theme();
    const groups = snapshot();
    const all = groups.flatMap((g) => g.rows);
    const rail = this.width < 160,
      narrow = this.width < 300;
    const compact = layoutOptions().compact;
    const order = [],
      items = [];
    const shades = [t.working, t.accent, t.done, t.blocked];
    const focused = all.find((row) => row.pane.focused)?.pane.pane;
    const moved = focused && focused !== this.focused;
    this.focused = focused;
    for (const [i, group] of groups.entries()) {
      const rows = group.rows.filter((row) => matches(row.state, this.filter));
      if (!rows.length && this.filter !== "all") continue;
      if (moved && rows.some((row) => row.pane.focused))
        this.folded.delete(group.name);
      if (!rail)
        items.push(
          this.heading(group, rows.length, t, shades[i % shades.length]),
        );
      if (!rail && this.folded.has(group.name)) continue;
      for (const row of rows) {
        if (row.pane.status && row.state !== "offline")
          order.push(row.pane.terminal);
        if (moved && row.pane.focused) this.scroll.scroll_to_item(items.length);
        items.push(this.task(row, t, compact, rail));
      }
    }
    setAgentOrder(order);
    const controls = filters.map(([id, label, short]) => {
      const count = all.filter((row) => matches(row.state, id)).length;
      const active = this.filter === id;
      return button("mode-" + id, label + " (" + count + ")", t)
        .flex_1()
        .h(30)
        .gap(5)
        .text_size(12)
        .font_medium()
        .bg(active ? t.accent : t.hover)
        .text_color(active ? t.background : t.muted)
        .on_click((_e, cx) => this.show(id, cx))
        .when(this.width >= 205, (el) => el.child(narrow ? short : label))
        .child(String(count));
    });
    const empty =
      this.filter === "all"
        ? "Create a space to get started."
        : this.filter === "running"
          ? "No agents running."
          : "Nothing needs you.";
    return v_flex()
      .id("project-root")
      .size_full()
      .bg(t.chrome)
      .px(rail ? 3 : 10)
      .text_size(13)
      .on_size_change((size, cx) => {
        if (this.width !== size.width) {
          this.width = size.width;
          cx.notify();
        }
      })
      .when(!rail, (el) =>
        el
          .child(
            line()
              .h(48)
              .px(4)
              .child(
                text("Projects")
                  .font_semibold()
                  .text_size(19)
                  .text_color(t.foreground),
              )
              .child(
                button("new-space", "New space" + shortcut("space.new"), t)
                  .px(8)
                  .h(28)
                  .text_size(12)
                  .text_color(t.accent)
                  .on_click((_e, cx) => {
                    this.show("all", cx);
                    run("space.new");
                  })
                  .child(narrow ? "+" : "+ New space"),
              ),
          )
          .child(line().gap(5).pb(9).children(controls)),
      )
      .child(
        v_flex()
          .id("task-list")
          .flex_1()
          .min_h(0)
          .overflow_y_scrollbar()
          .track_scroll(this.scroll)
          .children(items)
          .when(!rail && !items.length, (el) =>
            el.child(div().p(12).text_color(t.muted).child(empty)),
          ),
      );
  }
}
