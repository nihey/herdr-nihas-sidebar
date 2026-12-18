# Herdr Sidebar

[![Checks](https://github.com/nihey/herdr-sidebar/actions/workflows/checks.yml/badge.svg)](https://github.com/nihey/herdr-sidebar/actions/workflows/checks.yml)
[![CC0 1.0](https://img.shields.io/badge/CC0-1.0-f7ca18)](LICENSE)

**Find the agent waiting for you.** Group related [Herdr](https://herdr.dev/) workspaces under one project, fold the quiet ones, and jump straight to the next task.

[Try the interactive demo](https://nihey.github.io/herdr-sidebar/) · [Quick start](#quick-start) · [Controls](#controls) · [Contribute](CONTRIBUTING.md)

[![Animated walkthrough showing Task Details and a jump from a review to its terminal](docs/walkthrough.gif)](https://youtu.be/XpQGn39kf2Q)

[Watch the full 46-second walkthrough on YouTube](https://youtu.be/XpQGn39kf2Q). The film follows a review in Orbit. All project names, tasks and terminal output are fictional.

## How it works

Each Herdr pane becomes a task. Inside each project, requests for input come first, followed by completed work for review, working agents, idle agents, unknown states and plain terminals. **Needs you** shows only the first two groups. **Task Details** starts on, with a second line for the workspace label and agent.

This is an independent companion to Herdr. A 44-column tmux pane sits beside the regular Herdr client. The sidebar reads a local session snapshot every 2.5 seconds. Choosing an agent focuses its pane. Choosing a shell focuses its tab. Filtering and folding only change the view.

## Quick start

Try the interactive fixture with Node.js 22.18+ on the 22 line or Node 24. No npm install, Herdr session or network access is needed after cloning.

```sh
git clone https://github.com/nihey/herdr-sidebar.git
cd herdr-sidebar
node start.mts --demo
```

Press **f** to narrow twelve tasks to six. Select **Choose a migration** with the mouse, or move with the arrow keys and press **Enter**. Press **q** to exit.

### Connect to Herdr

Use a Unix terminal with [Herdr](https://herdr.dev/) and [tmux](https://github.com/tmux/tmux) on your PATH. Tested on Linux with Herdr 0.9.5, tmux 3.5a and Node 22.23.4. Allow at least 110 columns for both panes. From an outer terminal, run the launcher.

```sh
node start.mts
```

This opens or reattaches the named Herdr session `sidebar`. To choose another named session, run `node start.mts --session work`. The default Herdr session is reserved. A fresh session starts in your current directory. You can also run the launcher by absolute path from a project folder.

The launcher uses [herdr.toml](herdr.toml) and a dedicated tmux server with [tmux.conf](tmux.conf). It leaves your config files alone. A server already running with a different config may retain its original sidebar. Start a new named session to try the bundled layout. Avoid sourcing this tmux config in a shared server because it forwards Ctrl+B to Herdr.

**Alt+Q** detaches the client and ends this temporary tmux layout. The Herdr session persists. Return by running the same launch command.

## Controls

| In the sidebar  | Action                                      |
| --------------- | ------------------------------------------- |
| Click a project | Expand or collapse it                       |
| ↑ / ↓ or j / k  | Move between projects and tasks             |
| Enter or Space  | Toggle the selected project or focus a task |
| f               | Switch between All and Needs you            |
| d               | Toggle workspace and agent details          |
| c / o           | Collapse or open all projects in this view  |
| Wheel           | Scroll                                      |
| r / Esc         | Refresh or clear the selection              |
| q or Ctrl+C     | Close just the sidebar                      |

Use **Alt+Left** and **Alt+Right** to switch panes or click inside one. In Herdr, **Ctrl+B** then **Shift+N** creates a workspace in the current folder. **Ctrl+B** then **c** opens another tab.

## Group related workspaces

By default each workspace label is a project. Copy [config.example.json](config.example.json) to `config.json` beside the launcher, or pass a file with `--config /path/to/projects.json`.

```json
{
  "projects": [
    { "name": "Orbit", "labels": ["orbit-web", "orbit-api"] },
    { "name": "Beacon", "labels": ["beacon", "beacon-cli"] }
  ]
}
```

Match workspace labels exactly, ignoring case. Listed projects are pinned in file order. Unmatched names follow alphabetically. An empty group disappears until a pane matches it. Restart the launcher after editing the file. Your local `config.json` is ignored by Git.

## Privacy and troubleshooting

- The terminal reads snapshot metadata, including terminal titles. It does not capture scrollback or send telemetry. Titles can contain sensitive information, so use the demo for screenshots.
- **Waiting for Herdr** means the named server is starting or the snapshot could not be read. Check `herdr --version`, the session name and the selected Herdr binary. Press **r** to retry.
- If your terminal intercepts Alt combinations, click a pane. The sidebar needs at least 30 columns and 10 rows. Folded status counts need 42 columns.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and [SECURITY.md](SECURITY.md) for private reports. This project is dedicated to the public domain under [CC0 1.0 Universal](LICENSE). Herdr and tmux are separate projects.
