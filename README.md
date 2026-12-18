# Herdr Sidebar

[![Checks](https://github.com/nihey/herdr-sidebar/actions/workflows/checks.yml/badge.svg)](https://github.com/nihey/herdr-sidebar/actions/workflows/checks.yml)
[![CC0 1.0](https://img.shields.io/badge/CC0-1.0-f7ca18)](LICENSE)

**Find the agent waiting for you.** Group related [Herdr](https://herdr.dev/) workspaces under one project, fold the quiet ones, and jump straight to the next task.

[Interactive demo](https://nihey.github.io/herdr-sidebar/) · [Quick start](#quick-start) · [Shortcuts](#controls) · [Project groups](#group-related-workspaces) · [Reclassify a tab](#reclassify-a-tab) · [Troubleshooting](#troubleshooting)

## Everyday shortcuts

Click the **left pane** for Projects or the **right pane** for Herdr. **Alt+Left** and **Alt+Right** switch sides. In Herdr, **Ctrl+B → c** means press Ctrl+B, release both keys, then press lowercase c.

| I want to…                                   | What to do                                                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start a new agent session in a project group | Select a task in the group. Press **Ctrl+B → c**, accept or edit the tab name, then press **Enter**. Run `claude` or `codex` in the new terminal. |
| Create a new project group                   | Press **Ctrl+B → Shift+N** for a workspace, then **Ctrl+B → Shift+W** to give it a unique name. Press **Enter**.                                  |
| Group just one existing tab                  | Run `herdr-group --project "Design"` in that tab. A new name creates a group. [Set up the command](#set-up-herdr-group).                          |
| Find any terminal or agent                   | In Herdr, press **Ctrl+B → g**, then **/** to search. Use **↑ ↓** and **Enter**.                                                                  |
| See every task                               | In Projects, click **All**, then press **o** to expand every group. Scroll to see the rest.                                                       |
| Remove an empty group                        | In Projects, select its **(0)** heading, press **Delete**, then **y**. **n**, **Esc** or **Enter** cancels.                                       |
| Leave and return later                       | Press **Alt+Q**. Run the same launcher command again to reattach.                                                                                 |

A new tab follows its **workspace's** group. If you assigned only the original tab to a different group, use `herdr-group --project "Design"` in the new tab too. For a group with no tasks, [create a matching workspace](#group-related-workspaces).

[![Animated walkthrough showing Task Details and a jump from a review to its terminal](docs/walkthrough.gif)](https://youtu.be/XpQGn39kf2Q)

[Watch the 46-second walkthrough on YouTube](https://youtu.be/XpQGn39kf2Q). The film follows a review in Orbit. All project names, tasks and terminal output are fictional.

## Quick start

Use Node.js 22.18+ on the 22 line or Node 24. The demo works offline after cloning and needs no npm install, tmux or Herdr session.

```sh
git clone https://github.com/nihey/herdr-sidebar.git
cd herdr-sidebar
node start.mts --demo
```

Press **f** to narrow twelve tasks to six. Click **Choose a migration**, or use the arrow keys and **Enter**. Press **q** to exit. Workspace creation and tab assignment require a live session.

### Connect to Herdr

Use an outer Unix terminal at least 110 columns wide with [Herdr](https://herdr.dev/) and [tmux](https://github.com/tmux/tmux) on your PATH. Tested on Linux with Herdr 0.9.5, tmux 3.5a and Node 22.23.4.

```sh
node start.mts
```

This starts or reattaches the named session `sidebar`. For a separate set of workspaces, run `node start.mts --session work`. The launcher reserves Herdr's `default` session. A fresh session starts in your current directory, so you can run the launcher by absolute path from a project folder.

The launcher uses [herdr.toml](herdr.toml) and a private tmux server with [tmux.conf](tmux.conf). The right side of the tab bar shows the hostname of the machine running the Herdr server. The launcher leaves your existing configuration alone. Avoid sourcing this tmux config in a shared server because it forwards Ctrl+B to Herdr.

### Set up herdr-group

The examples use `herdr-group` so you can run the command from any project directory. To add it on Unix, run these commands from the repository root with `~/.local/bin` on your PATH. Skip this step if you already have the command.

```sh
mkdir -p "$HOME/.local/bin"
ln -s "$PWD/src/group.mts" "$HOME/.local/bin/herdr-group"
herdr-group --help
```

You can also replace `herdr-group` with `node /absolute/path/to/herdr-sidebar/src/group.mts`. Stay in the project's directory when classifying by folder.

## How it works

A **Herdr session** holds workspaces. Each **workspace** has tabs, and each **tab** can contain multiple terminal panes. A **project group** is a sidebar heading that brings related tasks together, even across workspaces in the same session.

```text
▾ Orbit (2)                          project group · two panes
  × Choose a migration   Needs input  task title and status
    orbit-api · Claude               workspace and agent
  ◐ Account menu         Working
    orbit-web · Codex
```

The count includes every pane, including plain shells. The sidebar refreshes every 2.5 seconds. Requests for input come first, followed by reviews, working agents, idle agents, unknown states and shells. **Needs you** shows only requests and reviews. A count like **(2/6)** means two of six tasks need attention.

## Controls

### In Projects on the left

| Key or action           | Result                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------- |
| Click a project heading | Expand or fold the group. Clicking an empty heading selects it.                     |
| **↑ ↓** or **j / k**    | Move between headings and tasks                                                     |
| **Enter** or **Space**  | Toggle a group or focus a task. Agents focus their pane and shells focus their tab. |
| **f**                   | Switch between **All** and **Needs you**                                            |
| **d**                   | Toggle the workspace and agent detail line                                          |
| **c / o**               | Collapse or open all groups in this view                                            |
| **Delete** then **y**   | Remove the selected empty heading after confirmation                                |
| Mouse wheel             | Scroll                                                                              |
| **r / Esc**             | Refresh or clear the selection                                                      |
| **q** or **Ctrl+C**     | Close only the Projects pane                                                        |

### In Herdr on the right

Press **Ctrl+B**, release it, then use the key in the first column.

| Next key             | Action                                                                               |
| -------------------- | ------------------------------------------------------------------------------------ |
| **c**                | Open a terminal tab in this workspace. Press **Enter** to accept the suggested name. |
| **n / p** or **1–9** | Next tab, previous tab or tab by number                                              |
| **Shift+T**          | Rename the tab                                                                       |
| **Shift+N**          | Create a workspace in the current directory                                          |
| **Shift+W**          | Rename the current workspace                                                         |
| **v** or **-**       | Split side by side or top to bottom                                                  |
| **h / j / k / l**    | Focus the pane to the left, below, above or right                                    |
| **z**                | Toggle zoom for the current pane                                                     |
| **g**                | Open **Go to**. Press **/** to search, **Enter** to switch or **Esc** to close.      |
| **b**                | Toggle Herdr's built-in sidebar                                                      |
| **w**                | Enter workspace navigation. Use **↑ ↓** and **Enter**, or **Esc** to leave.          |
| **?**                | Show Herdr's keybindings                                                             |

**Two sidebars are available.** The bundled layout starts with Herdr's built-in sidebar hidden. **Ctrl+B → w** can therefore show only a small **NAVIGATE** footer. Press **Esc**, then **Ctrl+B → g** for a visible picker. To restore the custom Projects pane after closing it, press **Alt+Q** and rerun the launcher.

## Group related workspaces

**Create a group with the keyboard.** In Herdr, press **Ctrl+B → Shift+N**, then **Ctrl+B → Shift+W**. In the rename prompt, press **Ctrl+C** to clear the suggested name, type `Design` and press **Enter**. If no rule matches that name, the sidebar creates a **Design** heading. Give another workspace the same name to put its tasks there too.

**Start work in an empty group.** Create a workspace and give it the group name or one of its configured labels. To start in a specific folder, run this from an outer shell, substituting an existing directory and the session you launched.

```sh
herdr --session sidebar workspace create --cwd "$HOME/projects/orbit-api" --label orbit-api --focus
```

**Keep a group across restarts.** Copy [config.example.json](config.example.json) to `config.json` beside the launcher, or pass `--config /path/to/projects.json`. Restart the launcher after editing. Git ignores your local `config.json`.

```json
{
  "projects": [
    { "name": "Orbit", "labels": ["orbit-web", "orbit-api"] },
    { "name": "Beacon", "labels": ["beacon", "beacon-cli"] },
    { "name": "Design", "labels": [] }
  ]
}
```

Workspace labels match exactly, ignoring case. Configured projects appear in file order, followed by unmatched names alphabetically. The example pins **Design** even before it has a task.

**Close the last task.** In **All**, its heading stays visible with **(0)**. Configured groups survive restarts. Other empty names stay in memory until the sidebar exits. **Needs you** hides empty groups.

**Remove a heading.** Click the empty heading or use the arrows, press **Delete** and confirm with **y**. Any other key cancels. The sidebar checks again for live tasks before saving. The grouping rule remains active. Matching tasks bring the heading back while they are present. No pane or workspace is closed.

### Reclassify a tab

Run `herdr-group` inside a tab to assign it by working directory. From another terminal, use `--list` to find its tab ID. Replace the example ID below with yours. Each row is a separate action.

| Command                                | Result                                                          |
| -------------------------------------- | --------------------------------------------------------------- |
| `herdr-group --list`                   | Show tab IDs, current groups, directory matches and task titles |
| `herdr-group w2:t1 --dry-run`          | Preview the assignment                                          |
| `herdr-group w2:t1`                    | Assign by directory                                             |
| `herdr-group w2:t1 --project "Design"` | Choose or create a group for this tab                           |
| `herdr-group w2:t1 --reset`            | Restore the workspace rule                                      |

The command uses the calling named session, or `sidebar` outside Herdr. If you launched with a custom session or config, use the same options, for example `herdr-group --session work --config /path/to/projects.json --list`.

The nearest enclosing folder matching a configured label or known project wins. With the example config, a tab in `orbit-api/src` goes to **Orbit**. All split panes must agree. If they disagree or there is no match, use `--project`.

Assignments affect one tab and all its panes. Other tabs keep their groups. The command makes a one-time choice, so rerun it after changing directories. A saved assignment takes precedence over workspace labels while at least one original terminal remains in the tab.

### Move a running terminal to another workspace

Grouping changes where tasks appear in Projects. To change the actual Herdr layout, list the IDs in the intended session first.

```sh
herdr --session sidebar workspace list
herdr --session sidebar pane list
```

Choose **one** destination. Use a **pane ID** such as `w3:p1` for a move. A **tab ID** such as `w3:t1` is for `herdr-group`.

| Destination                      | Example command                                                                  |
| -------------------------------- | -------------------------------------------------------------------------------- |
| New tab in an existing workspace | `herdr --session sidebar pane move w3:p1 --workspace w2 --new-tab --focus`       |
| New workspace                    | `herdr --session sidebar pane move w3:p1 --new-workspace --label Design --focus` |

The terminal keeps running. **Moving the last pane closes its old workspace.** List IDs again after a move because Herdr can assign new ones.

## Troubleshooting

- **Missing tasks** — Switch to **All**, press **o**, and scroll. Check `herdr session list` if you launched a different named session. Each sidebar shows one session.
- **Waiting for Herdr** — Check `herdr --version`, the session name and the selected binary. Press **r** to retry.
- **Unexpected layout** — A running server may retain its original config. Try a fresh named session. If your terminal intercepts Alt combinations, click a pane. Projects needs at least 30 columns and 10 rows. Folded status counts need 42 columns.

## Local state and privacy

The sidebar reads local snapshot metadata, including terminal titles. It does not capture scrollback or send telemetry. The output of `herdr-group --list` can include private task titles. Use the offline demo for screenshots and keep live output out of issues and commits.

Each named session stores preferences under `~/.local/state/herdr-sidebar/<session>/`, or under `$XDG_STATE_HOME` when set. The file `tab-groups.json` holds tab IDs, terminal IDs and assigned project names. The file `hidden-projects.json` holds removed headings. To restore an empty heading, remove its name from that array and restart the sidebar.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and [SECURITY.md](SECURITY.md) for private reports. This project is dedicated to the public domain under [CC0 1.0 Universal](LICENSE). Herdr and tmux are separate projects.
