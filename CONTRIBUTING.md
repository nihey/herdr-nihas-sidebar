# Contributing to Herdr Nihas Sidebar

A small example is the best starting point. Open the [bug form](https://github.com/nihey/herdr-nihas-sidebar/issues/new?template=bug.yml) or [feature form](https://github.com/nihey/herdr-nihas-sidebar/issues/new?template=idea.yml) and describe the task you were doing. Pull requests for small fixes are welcome directly.

## Set up a change

Fork the repository and clone your fork. Use Node 22.18+ from the 22 line or Node 24. Development dependencies are only needed for checks and building the website.

```sh
npm ci
node start.mts --demo
npm run lint:fix
npm run build
npm test
```

For a UI change, try a narrow terminal and one at least 44 columns wide. Expand **Orbit**, filter to **Needs you**, toggle details, fold everything and reopen a project. Check mouse and keyboard selection, the Running tab, the quota toggle and terminal creation from a project and a specific task. Press **x** to take Studio offline, verify **Needs you** counts only reachable tasks and press **x** again to recover. If you need Herdr, use a fresh named session from an outer terminal. Include the versions you tested.

## Where to work

- Edit grouping, parsing, priority and focus targets in `src/model.mts`. Add tests using fictional labels.
- Keep tab classification in `src/tab-groups.mts` and command parsing in `src/group-command.mts`. Use a temporary `XDG_STATE_HOME` for integration checks. Never point tests at personal preferences.
- Keep profile resolution and independent polling in `src/machines.mts`. Test with fictional profiles and duplicate pane IDs. For live integration, isolate both client preferences and test servers and use a synthetic image on an isolated clipboard.
- Test quota providers with synthetic, numeric fixtures. Keep the status-line helper transparent to existing renderers. Test the **+** action only on disposable sessions.
- Edit keyboard input and terminal rows in `src/sidebar.mts`. Keep refresh read-only and treat all labels and titles as untrusted text.
- Edit the browser interaction in `site/app.ts`. Run `npm run build` and include the generated `docs/app.js`. The demo uses the same sample tasks as the terminal.
- Keep startup and demo usage free of runtime npm dependencies.

Describe user-visible changes in the README. Use only demo captures in public discussions. Follow [SECURITY.md](SECURITY.md) for sensitive reports.

By submitting a contribution you agree to dedicate it under [CC0-1.0](LICENSE). Only include work you are entitled to contribute.
