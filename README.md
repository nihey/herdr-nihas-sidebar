# Herdr Nihas Sidebar

[![Checks](https://github.com/nihey/herdr-nihas-sidebar/actions/workflows/checks.yml/badge.svg)](https://github.com/nihey/herdr-nihas-sidebar/actions/workflows/checks.yml)
[![CC0 1.0](https://img.shields.io/badge/CC0-1.0-f7ca18)](LICENSE)

**Find the agent waiting for you.** Group related [Herdr](https://herdr.dev/) workspaces across computers under one project, fold the quiet ones, and jump straight to the next task.

**Using the desktop app?** Install the [Herdr App layout](#herdr-app-layout). For Herdr TUI in a terminal, follow the [tmux quick start](#quick-start). Each version works with its own sessions.

[Interactive demo](https://nihey.github.io/herdr-nihas-sidebar/) · [Quick start](#quick-start) · [Shortcuts](#controls) · [Running and limits](#running-agents-and-quota-remaining) · [Multiple machines](#one-project-across-machines) · [Image paste](#paste-images-into-a-chat) · [Project groups](#group-related-workspaces) · [Reclassify a tab](#reclassify-a-tab) · [Troubleshooting](#troubleshooting)

## Herdr App layout

[![Herdr Nihas Sidebar in the desktop app with fictional projects, a migration question and a benchmark](herdr-nihas-sidebar/preview.png)](herdr-nihas-sidebar/RECIPE.md)

The [desktop layout](herdr-nihas-sidebar/) adds a Projects column to [Herdr App](https://herdr.dev/download/). It works directly with the app’s spaces, tabs and connected machines. The desktop mod needs no Node.js, tmux, API keys or external helpers.

Open Herdr App once. Ask your coding agent to install the layout alongside your current one.

> Read `~/.config/herdr-app/AGENTS.md`, then review and install the layout at https://github.com/nihey/herdr-nihas-sidebar/tree/main/herdr-nihas-sidebar in its own slot. Preserve my existing layouts and key bindings.

To install manually, review the [recipe and files](herdr-nihas-sidebar/RECIPE.md). From the root of this checkout on Linux or macOS, run the following with Herdr App open. The commands stop if either name is taken.

```sh
(
  set -eu
  app=${HERDR_APP_HOME:-"$HOME/.config/herdr-app"}
  test -d "$app/layouts" && test -d "$app/mods" || exit 1
  test ! -e "$app/layouts/herdr-nihas-sidebar.json"
  mkdir "$app/mods/herdr-nihas-sidebar"
  cp herdr-nihas-sidebar/mods/herdr-nihas-sidebar/* "$app/mods/herdr-nihas-sidebar/"
  herdr-app check "$app/mods/herdr-nihas-sidebar"
  cp -n herdr-nihas-sidebar/layouts/herdr-nihas-sidebar.json "$app/layouts/"
  herdr-app do layout.switch --name herdr-nihas-sidebar
  herdr-app status
)
```

Click **New space**, then rename it with **Shift+F2** on Linux. Spaces with the same name share a heading across machines. Select a row to focus that exact terminal. Click **+** beside a project to open another shell there. Hover first to see the target computer and space. Choose **Needs you** for input and reviews, or **Running** for active jobs. **Settings → Look** has a compact mode.

With the default Linux shortcuts, **Ctrl+Shift+T** opens a tab in the active space, **Ctrl+Shift+B** toggles Projects and **Ctrl+Shift+L** cycles layouts. To uninstall, switch to another layout and remove only the layout file and mod directory you added. The desktop version has its own [project aliases](herdr-nihas-sidebar/RECIPE.md#watch-out). The quota panel, `herdr-group` and the remaining instructions below apply to the tmux version.

## Everyday shortcuts

Click the **left pane** for Projects or the **right pane** for Herdr. **Alt+Left** and **Alt+Right** switch sides. In Herdr, **Ctrl+B → c** means press Ctrl+B, release both keys, then press lowercase c.

| I want to…                         | What to do                                                                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Start another terminal in a group  | Click **+** beside the project, or select a task and press **+**. Run `claude`, `codex` or `agy` there. In Herdr, **Ctrl+B → c** opens the tab dialog. |
| Choose the computer for a terminal | Click **@** next to **+**, then click a machine or press its number. [Connect another computer](#one-project-across-machines) to enable this choice.   |
| Keep an eye on a session           | Click **☆** beside the task or press **s** in Projects. Click the **★** filter or press **Shift+S** to see your favorites.                             |
| See running agents                 | Click **Running** or press **g**. Press **a** to see All.                                                                                              |
| Check remaining quota              | Press **u**. [Connect the CLIs](#running-agents-and-quota-remaining) to see live data.                                                                 |
| Create a new project group         | Press **Ctrl+B → Shift+N** for a workspace, then **Ctrl+B → Shift+W** to give it a unique name. Press **Enter**.                                       |
| Group just one existing tab        | Run `herdr-group --project "Design"` in that tab. A new name creates a group. [Set up the command](#set-up-herdr-group).                               |
| Switch computers                   | In Projects, select a task on the other machine and press **Enter**. [Connect a machine](#one-project-across-machines).                                |
| Paste a screenshot                 | In the chat on the right, press **Ctrl+V**. A remote chat may show an image path.                                                                      |
| Find any terminal or agent         | In Herdr, press **Ctrl+B → g**, then **/** to search. Use **↑ ↓** and **Enter**.                                                                       |
| See every task                     | In Projects, click **All**, then press **o** to expand every group. Scroll to see the rest.                                                            |
| Remove an empty group              | In Projects, select its **(0)** heading, press **Delete**, then **y**. **n**, **Esc** or **Enter** cancels.                                            |
| Leave and return later             | Press **Alt+Q**. Run the same launcher command again to reattach.                                                                                      |

**+** keeps the source task's group, including a manual tab assignment. **Ctrl+B → c** follows the workspace's group.

[![Animated walkthrough showing Task Details and a jump from a review to its terminal](docs/walkthrough.gif)](https://youtu.be/XpQGn39kf2Q)

[Watch the 46-second walkthrough on YouTube](https://youtu.be/XpQGn39kf2Q). The film follows a review in Orbit. All project names, tasks and terminal output are fictional.

## Quick start

Use Node.js 22.18+ on the 22 line or Node 24. The demo works offline after cloning and needs no npm install, tmux or Herdr session.

```sh
git clone https://github.com/nihey/herdr-nihas-sidebar.git
cd herdr-nihas-sidebar
node start.mts --demo
```

Press **g** for the three working agents or **f** for the six tasks needing attention. Click **Choose a migration**, or use the arrow keys and **Enter**. Press **x** to simulate Studio going offline and **x** again to restore it. Press **q** to exit. Workspace creation and tab assignment require a live session.

### Connect to Herdr

Use an outer Unix terminal at least 110 columns wide with [Herdr](https://herdr.dev/) and [tmux](https://github.com/tmux/tmux) on your PATH. Tested on Linux with Herdr 0.9.5, tmux 3.5a and Node 22.23.4.

```sh
node start.mts
```

This starts or reattaches the named session `sidebar`. For a separate set of workspaces, run `node start.mts --session work`. The launcher reserves Herdr's `default` session. A fresh session starts in your current directory, so you can run the launcher by absolute path from a project folder.

The launcher uses [herdr.toml](herdr.toml) and a private tmux server with [tmux.conf](tmux.conf). The right side of the tab bar shows the hostname of the machine running the Herdr server. The launcher leaves your existing configuration alone. Avoid sourcing this tmux config in a shared server because it forwards Ctrl+B to Herdr.

### Running agents and quota remaining

**Star a session.** Click **☆** to mark a task without opening it. Click **★** on the same row to remove the star. With the keyboard, press **Alt+Left** and then **s** to toggle the active task, or use the arrow keys to select a different task first. Hover over a star to see its shortcut.

The **★** filter shows starred tasks across projects, including idle chats and last-known offline rows. Press **Shift+S** to toggle this view or **a** to return to All. Stars leave the normal task order and **Needs you** unchanged. An offline task keeps its star until you reconnect and can change it.

When Herdr reports a conversation ID, a star follows that chat if you resume it in a different pane on the same machine and Herdr session. Otherwise it applies to the current terminal ID. Closed chats disappear from the list until reopened. Both offline demos keep stars only until you exit or reload.

**Listen for starred sessions.** While Projects is open, a [rising chime](src/sounds/request.wav) means a starred agent needs input. A [falling chime](src/sounds/stop.wav) means it reached Review, went from Working to Idle, or exited to a shell during work or an input request. Press **m** in Projects to mute or restore these sounds for this launch. Herdr can still play its own notifications.

The sidebar checks all groups every 2.5 seconds, including folded and filtered tasks. Requests take priority if both events arrive in one refresh. Startup, reconnection and closing a pane stay quiet. Changes between polls can be missed. Audio plays on the sidebar computer using `pw-play`, `paplay` or `aplay` on Linux and `afplay` on macOS. The demos stay silent.

Click **Running** or press **g** in Projects to see only reachable agents Herdr reports as working. Plain terminals, idle agents, reviews and requests for input stay out of that count. Press **g** again or **a** for All. **f** still toggles Needs you.

**Open a terminal with +.** Hover over the **+** beside a project to see `New terminal [+]`. Click it even when the group is folded. For the keyboard shortcut, focus Projects with **Alt+Left**, select a heading or task with the arrow keys and press **+**. Hovering leaves the keyboard selection and the active pane alone.

The button uses the active task in that group when possible, then the first reachable workspace by number. Select a specific task before pressing **+** to choose its computer, workspace and directory. The sidebar opens a new terminal tab, switches to All and focuses Herdr. Run your agent in the new terminal.

- The terminal uses the source pane's reported directory when available. A manual project assignment carries over to the new tab.
- An empty heading creates a local workspace named for the group. To choose the initial directory yourself, use the [workspace command](#group-related-workspaces).
- A group with only offline tasks has no active **+**. If a connection drops during creation, check All before trying again.

**Show limits with u.** The panel above the shortcuts shows percentages **remaining** in the 5-hour and 7-day windows for accounts on the computer running the sidebar. Switching to a remote task keeps those local readings. A dash means the CLI did not report a current value. The panel needs 16 rows. Press **u** again to hide it. To show it at launch, add `"limits": true` next to `"projects"` in your local config. The offline demos always use sample numbers.

| Row    | Source                                                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Codex  | The installed Codex CLI's app server reports account rate limits through `account/rateLimits/read`. Windows are matched by duration.             |
| Claude | The optional [Claude Code status line](https://code.claude.com/docs/en/statusline) integration below reads the limits supplied after a response. |
| Agy    | `agy usage --json` reports separate Gemini and Claude/GPT pools. These are independent of the Claude Code row.                                   |

While the live panel is visible, Codex and Agy refresh independently about once a minute and when a reported quota window resets. Press **r** in Projects or reopen the panel with **u** to check both sooner. Each provider shares an in-flight request and skips manual checks within ten seconds of the last start. Hiding the panel or shrinking it below 30 columns or 16 rows stops new checks.

**Reading age.** A label like `Codex · 12s` means the CLI returned that reading 12 seconds ago. Both Agy rows share a timestamp, shown where space permits. Claude’s age comes from its last status-line update. Refreshing rereads that local file and cannot force Claude Code to report new usage. The sidebar sends no prompts, reads no chat histories and runs no usage commands on SSH hosts.

**Reading the Codex row.** Some accounts report just the weekly window. `n/a` in the other column means Codex omitted it. After a temporary failure, the sidebar retries after 30 seconds, then backs off to five minutes. `cached` marks a previous reading kept in memory for up to 15 minutes, subject to its reset time. For `sign in`, run `codex login` on the computer displaying Projects. For `no CLI`, check that `codex` is on the launcher's PATH. `no data` means the CLI returned no usable window.

#### Connect Claude Code

For an existing status line, prefix its command in your local Claude Code settings with the helper below. Substitute an absolute path to the checkout. Keep your existing command after the pipe. For example, if the current command is `node ~/.claude/statusline.js`, use the following setting.

```json
{
  "statusLine": {
    "type": "command",
    "command": "node /absolute/path/to/herdr-nihas-sidebar/src/claude-limits.mts --pipe | node ~/.claude/statusline.js"
  }
}
```

With no existing renderer, use just `node /absolute/path/to/herdr-nihas-sidebar/src/claude-limits.mts` without `--pipe`. The helper saves only numeric balances, resets and a timestamp in `herdr-sidebar/limits/claude.json` under the local state root. It forwards the original input to the next command only with `--pipe`. The sidebar ignores readings after their reset or 30 minutes without an update. Restore the previous command before removing the checkout.

### One project across machines

Keep one named Herdr session on each computer. For example, **Desk** can run tests in `orbit-web` while **Studio** builds `orbit-api`. Both jobs appear under **Orbit**. Each machine still owns its processes, files and working directories.

1. On the computer where you open the sidebar, check `herdr machine list`. Use an enabled [Herdr SSH profile](https://herdr.dev/tui/docs/connecting-machines/) for a **named** remote session. To set one up, replace `studio-host` below with a trusted SSH alias. Herdr can prepare the remote server and start the named session during setup.

   ```sh
   herdr machine add studio-host --label Studio --remote-session work
   herdr --machine Studio workspace list
   ```

2. Add the machine labels to your local `config.json`. The example uses the same project rules on both computers. Labels in `machines` must match saved profiles exactly. Use distinct labels of 1–12 characters. Keep SSH addresses and credentials in your private SSH and Herdr settings.

   ```json
   {
     "localLabel": "Desk",
     "machines": ["Studio"],
     "projects": [{ "name": "Orbit", "labels": ["orbit-web", "orbit-api"] }]
   }
   ```

3. Run `node start.mts --session sidebar`. Expand **Orbit**. Click a task or select it and press **Enter**. Wait for the right pane to show the target machine before typing. **Alt+Left** takes you back to Projects. Select a Desk task to return to the local session. Press **d** for compact rows with machine labels.

The launcher starts the named local server if needed, then attaches the right pane with separate client preferences. This keeps Herdr from connecting other saved profiles in the background. Use **Projects** to switch machines. Omitting `machines` keeps the single-computer layout. Add more saved labels to include more computers. To stop showing one, remove its label from the array and restart the launcher. The sidebar leaves the saved profile and running session in place.

**Choose where to start a terminal.** Click **@** beside the project’s **+** or press **Alt+Left**, select a task or group and press **@**. With no selection, **@** uses the active task. Pick a machine by clicking its row, typing its number or pressing **↑ ↓** and **Enter**. **Esc** cancels. The regular **+** still opens a terminal immediately.

The picker shows the destination workspace on each computer. An existing project opens a new tab in the selected or preferred terminal’s directory there. **New workspace** creates a workspace named for the project on that machine. Files stay on their original computer. An offline destination cannot be selected. If a connection drops during creation, check **All** before trying again.

To choose an initial folder on Studio, run `herdr --machine Studio workspace create --label orbit-api --cwd '~/projects/orbit-api' --focus` from an outer local terminal with a directory that exists on Studio. Quote a remote path beginning with `~` so the local shell leaves it alone.

**Reclassify a remote tab.** Run [herdr-group](#set-up-herdr-group) on the computer displaying the sidebar. Pass the remote label and the tab ID reported for that computer. The optional `--session` still names the **local** sidebar session.

```sh
herdr-group --machine Studio --list
herdr-group --machine Studio w1:t2 --dry-run
herdr-group --machine Studio w1:t2 --project Orbit
herdr-group --machine Studio w1:t2 --reset
```

Omit `--project` and `--dry-run` to assign by the tab's directory on Studio. Matching tab IDs on Desk keep their own assignments. To move the terminal itself, use the [workspace commands](#move-a-running-terminal-to-another-workspace) on its host. Switching machines never moves a process between them.

#### Paste images into a chat

Copy an image or screenshot to your **local desktop clipboard**, focus the chat on the right and press **Ctrl+V** without a prefix. Use a terminal that forwards the keystroke. **Ctrl+Shift+V** usually pastes text.

- **Local chat** — The chat application handles the image as usual.
- **Remote chat** — Herdr's [native remote client](https://herdr.dev/tui/docs/persistence-remote/) copies the image over SSH and pastes a temporary path on that machine. In Codex you may see the path instead of an image preview. Ask the agent to inspect that file and keep the connection open until it has read it. The chat must be able to read local image files on the remote host.

Pasting an image sends it to the machine you selected. Check the hostname before pasting sensitive material.

#### If a machine disconnects

| What happens                                   | What you see and what to do                                                                                                                                                                        |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SSH or Wi-Fi drops                             | Jobs can continue on a powered, awake host. The sidebar marks its last known tasks **Offline** and skips them in **Needs you**. Other machines stay usable. Network-dependent jobs may still fail. |
| A worker shuts down                            | Its running processes stop. After boot, start the named Herdr session there and check which jobs need restarting.                                                                                  |
| The computer displaying the sidebar shuts down | Its local processes stop. Jobs running on other computers can continue. Run the launcher again to reconnect.                                                                                       |
| A connection returns                           | The sidebar retries automatically. Select a task again to reopen its terminal if needed. **r** requests a refresh.                                                                                 |

The count in **All** includes last-known tasks. Before the first successful read, only the machine status is available. Removal of an empty heading requires a fresh check on every configured machine. If one is unreachable, the heading stays.

### Set up herdr-group

The examples use `herdr-group` so you can run the command from any project directory. To add it on Unix, run these commands from the repository root with `~/.local/bin` on your PATH. Skip this step if you already have the command.

```sh
mkdir -p "$HOME/.local/bin"
ln -s "$PWD/src/group.mts" "$HOME/.local/bin/herdr-group"
herdr-group --help
```

You can also replace `herdr-group` with `node /absolute/path/to/herdr-nihas-sidebar/src/group.mts`. Stay in the project's directory when classifying by folder.

## How it works

A **Herdr session** holds workspaces. Each **workspace** has tabs, and each **tab** can contain multiple terminal panes. A **project group** is a sidebar heading that brings related tasks together, even across computers.

```text
▾ Orbit (2)                          project group · two panes
  × Choose a migration   Needs input  task title and status
    Studio · orbit-api · Claude      machine, workspace and agent
  ◐ Account menu         Working
    Desk · orbit-web · Codex
```

The count includes every pane, including plain shells. Every 2.5 seconds the sidebar polls machines independently, skipping any request still in progress. Requests for input come first, followed by reviews, working agents, idle agents, unknown states and shells. **Needs you** shows only requests and reviews. A count like **(2/6)** means two of six tasks need attention.

## Controls

### In Projects on the left

| Key or action            | Result                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| Click a project heading  | Expand or fold the group. Clicking an empty heading selects it.                               |
| **↑ ↓** or **j / k**     | Move between headings and tasks                                                               |
| **Enter** or **Space**   | Toggle a group or focus a task. Agents focus their pane and shells focus their tab.           |
| **f**                    | Switch between **All** and **Needs you**                                                      |
| **x**                    | In the demo only, disconnect or reconnect Studio                                              |
| **g / a**                | Toggle Running or return to All                                                               |
| **s** or click **☆ / ★** | Star or unstar the selected task. With no selection, **s** uses the active task in this view. |
| **Shift+S**              | Toggle the **★ Starred** filter                                                               |
| **m**                    | Mute or restore star sounds for this launch                                                   |
| **+**                    | Create a terminal in the selected task or project                                             |
| **@**                    | Choose a machine for the new terminal when multiple computers are configured                  |
| **u**                    | Show or hide the local quota panel                                                            |
| **d**                    | Toggle the workspace and agent detail line                                                    |
| **c / o**                | Collapse or open all groups in this view                                                      |
| **Delete** then **y**    | Remove the selected empty heading after confirmation                                          |
| Mouse wheel              | Scroll                                                                                        |
| **r / Esc**              | Refresh or clear the selection                                                                |
| **q** or **Ctrl+C**      | Close only the Projects pane                                                                  |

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

- **Missing tasks** — Switch to **All**, press **o**, and scroll. Check `herdr session list` if you launched a different named session. Check the profile label and remote session with `herdr machine list`.
- **Waiting for Herdr** — Check `herdr --version`, the session name and the selected binary. Press **r** to retry.
- **Offline** — Run `herdr machine status Studio --json` and `herdr --machine Studio workspace list`. Check SSH and confirm the named session is running. Refreshing never starts a stopped remote server.
- **Unexpected layout** — A running server may retain its original config. Try a fresh named session. If your terminal intercepts Alt combinations, click a pane. Projects needs at least 30 columns and 10 rows. Folded status counts need 42 columns.

## Local state and privacy

Each local session keeps a private `favorites.json` file alongside its tab groups. It contains only hashes of conversation or terminal identifiers, scoped to the remote profile and session where applicable. Only a star or unstar action writes this file. Remove it to clear all stars for that sidebar session.

The sidebar reads snapshot metadata, including terminal titles, locally and over SSH for the profiles you select. It keeps last-known task rows in memory until exit. It does not capture scrollback or send telemetry. The output of `herdr-group --list` can include private task titles. Use the offline demo for screenshots and keep live output out of issues and commits.

The rename keeps the original state directory so existing sessions retain their preferences. Each named session stores preferences under `~/.local/state/herdr-sidebar/<session>/`, or under `$XDG_STATE_HOME` when set. The file `tab-groups.json` holds tab IDs, terminal IDs and assigned project names. Remote assignments live under `machines/<profile-id>/<remote-session>/tab-groups.json` in the same local directory. The right pane uses a separate client store in `herdr-sidebar/client/` under the state root. The file `hidden-projects.json` in the session directory holds removed headings. To restore an empty heading, remove its name from that array and restart the sidebar.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and [SECURITY.md](SECURITY.md) for private reports. This project is dedicated to the public domain under [CC0 1.0 Universal](LICENSE). Herdr and tmux are separate projects.
