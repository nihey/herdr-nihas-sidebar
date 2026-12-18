# Herdr Nihas Sidebar

See which projects need a decision while you work in the terminal. Fold quiet projects, find running jobs across computers, or open another shell beside a project you already have open.

![Herdr Nihas Sidebar](preview.png)

## What you see

- The window has a dark blue Projects column on the left and the active tab on the right. Start the column at 364 px. Keep Herdr’s search, sidebar toggle and machine controls at the edges.
- Put **New space** beside Projects. Below, give **All**, **Needs you** and **Running** live counts. Highlight the selected filter in sky blue.
- Each project gets a 36 px heading with a disclosure arrow, name, count and **+**. Cycle through gold, blue, mint and coral. Under each heading, give every terminal pane a 52 px row. Show a colored dot, the task title and its state. The quieter second line identifies the computer, space and program. Mark the active pane with a blue background.
- Use Herdr’s UI font at 19 px for Projects, 14 px for headings, 13 px for tasks and 11.5 px for details. Keep long labels on one line. Use navy (#182a3a) for the sidebar and deeper blue (#101c29) for terminals.
- Keep Herdr’s tab strip, split panes, pane controls, Files and Changes on the right. The picture shows a fictional migration question above a benchmark in the same tab. The layout works with any terminal content.

## How it behaves

- Combine spaces with matching names, including spaces on different machines. Keep projects in first-seen order. Within each, put coral **Input** first for blocked agents, mint **Review** for completed work, gold **Working** for active jobs, then grey **Idle**, **Shell** and **Offline**. A completed job goes idle once Herdr marks it seen.
- **Needs you** shows Input and Review. **Running** shows Working. Hide projects with no matches. Show a fraction when only some rows qualify. **All** includes shells. Unavailable machines contribute no active jobs. Any remaining offline rows are inert.
- Click a heading to fold its tasks. Click a task to focus its exact pane. When focus moves to a visible task, open its group and scroll it into view. Hover over a task for its full title, machine, space, program and state.
- Hover over **+** to check the destination. Use the active space in that project if ready, otherwise its first ready space. Omit the button if none are ready. A click opens one shell there, even on a folded group. Expand it and return to All. To choose a particular computer, focus one of its tasks first.
- **New space** uses Herdr’s normal creation flow. Use Shift+F2 to rename the space on Linux. With default Linux keys, Ctrl+Shift+T opens a tab in the active space, Alt+Down and Alt+Up navigate agents, Ctrl+Shift+B toggles the sidebar and Ctrl+Shift+L cycles layouts. Show the configured global shortcut in the new-space tooltip and on the active project’s plus.
- Under Settings → Look, offer one-line rows and a choice between hiding the sidebar and folding it to a strip of status dots. Hovering reveals a dot’s task. At narrow widths shorten the filter labels, then show counts only.

## Built from

- Use a graphite row layout in `layouts/herdr-nihas-sidebar.json`. Set `titlebar` to `none`, reserve space for the macOS controls and make the top blocks draggable. Use the bundled `mods/herdr-nihas-sidebar/preview.svg` for Settings.
- The resizable `sidebar` column contains the shipped `sheet-side` top and foot around the `herdr-nihas-sidebar` block. Set the custom mod’s placement to `none` so installing it leaves other layouts alone. Inside the mod, build a scrolling list with native GPUI elements and a scroll handle.
- The `work` column holds the shipped `sheet-tabs` above a row for `sheet-left-margin`, the active tab with `sheet-pane` headers, and the hidden `panel`. Its `panel-body` stack contains the shipped `files` and `changes` blocks.
- Read `spaces()`, `panes()` and `machines()` on render. Join each pane to its tab by the full ID. Prefer a pane name, then an explicit tab name, terminal title and program name. Use `props().projects` for optional label aliases, `theme()` for colors, `keys()` for hints and `layoutOptions()` for compact mode. Publish visible agents through `setAgentOrder`. Herdr appends unlisted agents to its navigation order.
- Call `pane.focus` with a pane ID, `space.new` for a space and `tab.new` with an explicit space ID for the group button. Recheck the group, machine and target on click. Pass the current folder when the source terminal is focused. Otherwise let Herdr inherit the destination space’s directory. Never retry a launch automatically.
- The custom mod uses Herdr’s in-memory model. It makes no network requests, runs no helper programs and reads no external files or terminal text.

## Watch out

- This is a Herdr App layout, tested on Linux with app 0.1.21 and core 0.1.23. It uses the desktop app’s own terminals and machine connections. It does not attach to separate Herdr TUI sessions or load tmux settings, saved tab assignments or quota providers.
- Names match exactly. To give different spaces a common heading, set the project block’s `props.projects` to an array such as `[{"name":"Orbit","labels":["orbit-api","orbit-web"]}]`. Keep machine prefixes on identifiers. Never use a task title to route an action.
- Count only terminal panes. Split terminals each get a row. Mod panes and helpers without a pane are excluded. Folds and the filter reset when the mod reloads. Below 160 px the sidebar shows dots, with the full list available again after widening.
- Preserve the shipped block IDs for the tab bar’s panel and sidebar controls. Keep the hidden margin an empty row. A block without content breaks layout loading even if the mod passes its own check.

## Done when

- In a clean profile, `herdr-app check` passes on the mod folder. Switch to `herdr-nihas-sidebar` and confirm `herdr-app status` reports the layout with no errors. Switch to the original layout and back.
- A blocked agent, a completed job, a working agent and a plain shell give counts of four, two and one. Focus a split and check the correct pane is highlighted.
- Filter to Running, fold a project in another space and click its plus. Exactly one new shell appears in that space, its project opens and All is selected.
- Confirm two matching spaces share a heading, dropping a machine suppresses its active counts, and a stale click cannot launch a shell on a different machine.
