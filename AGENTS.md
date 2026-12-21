# Herdr Nihas Sidebar

Read README.md and CONTRIBUTING.md first. TypeScript runs directly under Node. Keep the demo offline and the live launcher scoped to a named session and a private tmux server. Use test fixtures for development and a disposable named session for integration checks. Keep the generated Pages script in sync with site/app.ts and src/demo.mts. Use Herdr’s built-in hostname field for the machine label. Never commit captured terminal data or user configuration. Use fictional projects, task names and paths in all public media.

In All, seed project groups from the configured order and remember unmatched names in memory. Empty groups have no focus target. Keep Needs you limited to tasks requiring input or review.

Delete only hides empty headers. Require explicit confirmation and a fresh snapshot before saving hidden names in per-session local state. Never mutate Herdr or the grouping config from this action.

Keep the original `herdr-sidebar` state directory in `src/state.mts` for compatibility with existing installations.

Starred is a separate filter. Keep project order and urgency unchanged. Use the provider and conversation ID when available, falling back to the terminal ID. Scope by local session, remote profile and remote session. Persist only hashes on explicit toggles. Last-known offline favorites stay visible and read-only. Keep demo stars in memory.

Star sounds compare consecutive live snapshots across all projects, independent of the current view. Keep startup, reconnection, repeated states and demos silent. Play bundled audio locally without passing task data to players. Leave Herdr's native notifications alone.

Tab assignments override workspace labels in the view. Scope them to a named session, tab ID and matching terminal identity. Only explicit commands may write assignments. Keep paths and titles out of saved state.

Use opt-in saved machine labels only. Route reads and focus by profile ID, and attach the native Herdr client to its named session for remote image paste. Isolate the native client’s profile store so it cannot auto-connect unrelated profiles. Preserve the original state environment for the named server and its shells. Keep Ctrl+V free in tmux. Poll hosts independently. Include machine and terminal identity in task selection and scope remote assignments by profile and session. Exclude stale rows from actions and require fresh data on every host before hiding a heading.

Keep **+** immediate. With multiple hosts, **@** offers explicit terminal destinations. Use an anchor from the chosen host only. Recheck that host before creating a new workspace, keep offline choices unavailable and never fall back to another machine. Keep the picker order stable across refreshes.

Running includes reachable working agents only. Share tab geometry between rendering and mouse handling. Use the same cells for the project plus hint and click. Mouse motion and releases must leave focus, selection and confirmation prompts alone. The project plus button is an explicit create action. Revalidate the machine, terminal and group, preserve the working directory and any per-tab assignment, and never retry a create automatically.

Keep quota collection opt-in for live launches. Read limits only from local provider tools and the optional status-line filter. Poll Codex and Agy independently while visible, honor the earliest future window reset and coalesce manual refreshes per provider. Use the status-line timestamp for Claude. Never retain status-line input or account identities. Keep the demos offline with fictional values.

Treat missing Codex windows separately from failed requests. Retry transient failures independently of Agy, label recent cached readings and drop them on authentication failure. Never display raw provider errors.

The self-contained `herdr-nihas-sidebar/` folder is the native Herdr App gallery layout. Herdr loads plain ES modules. Keep the model type-checked with JSDoc and exercise it in `tests/gallery.test.mts`. Use machine-qualified pane and space IDs, revalidate creation targets, and never consult TUI state, credentials or terminal contents. Leave the mod placement at `none`. Keep the layout, mod, recipe and fictional preview together. Test with an isolated app home and core, run `herdr-app check` on the mod, then switch layouts and inspect `herdr-app status` for layout errors.
