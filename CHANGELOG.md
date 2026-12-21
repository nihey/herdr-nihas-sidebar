# Changelog

## Unreleased

- Click **@** beside a project to choose a computer for a new terminal. **+** still opens a terminal immediately.

- Add separate request and stop chimes for starred sessions in Projects. Press **m** to mute or restore the chimes.

- Star a terminal sidebar task with **s** or **☆**, then click the **★** filter or press **Shift+S** to see favorites across projects. Stars persist locally for resumed chats.

- Refresh visible Codex and Agy quotas about once a minute, at quota resets and on **r**. Show how old each reading is, including the last Claude status-line update.

- Rename the repository, desktop layout and mod to `herdr-nihas-sidebar`. Existing terminal sessions keep their state directory.

- Add a native [Herdr App layout](herdr-nihas-sidebar/RECIPE.md) with project groups across machines, live filters, per-project terminal creation and compact rows.

- Fix project **+** clicks and the **+** shortcut for Herdr workspace IDs containing letters.

- Distinguish missing Codex windows from sign-in and connectivity issues. Keep recent readings during short outages and press **r** to retry.
- Hover over the project **+** to see the new terminal shortcut. The browser demo also shows it on keyboard focus.
- Filter working agents with Running, or press **g**. Use the project **+** button or press **+** to create a terminal in the intended project.
- Toggle the local Codex, Claude and Agy quota panel with **u**. Include fictional limits and interactive controls in both demos.

- Group jobs across saved Herdr machines by project. Show each task’s machine, switch clients on selection and preserve native image paste with Ctrl+V.
- Keep unreachable tasks offline until their machine reconnects. Try the disconnect simulation in either demo.
- Scope remote tab assignments by profile and named session with `herdr-group --machine LABEL`.

- Show the server hostname on the right side of the Herdr tab bar.
- Show fictional projects and terminal output in the walkthrough and video.
- Keep empty project headings in All. Select an empty heading and confirm with Delete then y to hide it across restarts.
- Assign one tab to a project by directory or name with `herdr-group`. Preview matches, list tab IDs and reset assignments without moving terminals.
- Document project creation, new agent sessions, navigation and moving a running pane between workspaces.

## 0.1.0 · 2026-12-18

- Group named Herdr workspaces into collapsible projects with a configurable pin order.
- Surface requests and reviews first. Show workspace labels and agents in Task Details.
- Navigate by keyboard and mouse, and focus a task without moving any workspace.
- Try the same sample tasks in a terminal or on GitHub Pages.
