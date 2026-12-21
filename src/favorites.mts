import { createHash } from "node:crypto";
import { readState, writeState } from "./state.mts";

export type FavoritePane = {
  terminal_id?: string;
  agent?: string | null;
  agent_session?: { agent: string; kind: string; value: string } | null;
};

// The local session owns the file. A profile rename or a change in project
// should never change the identity of a chat inside that session.
export function favoriteId(
  pane: FavoritePane,
  remote?: { id: string; session: string },
) {
  const chat = pane.agent_session;
  const identity =
    chat?.kind === "id" &&
    chat.agent &&
    chat.agent === pane.agent &&
    typeof chat.value === "string" &&
    chat.value
      ? ["chat", chat.agent, chat.value]
      : typeof pane.terminal_id === "string" && pane.terminal_id
        ? ["terminal", pane.terminal_id]
        : undefined;
  if (!identity) return;
  return createHash("sha256")
    .update(JSON.stringify([remote?.id, remote?.session, ...identity]))
    .digest("hex");
}

export function loadFavorites(file: string) {
  const ids = readState(file);
  if (ids === undefined) return new Set<string>();
  if (
    !Array.isArray(ids) ||
    !ids.every((id) => typeof id === "string" && /^[a-f0-9]{64}$/.test(id))
  )
    throw new Error("Invalid favorites");
  return new Set<string>(ids);
}

export function setFavorite(file: string, id: string, enabled: boolean) {
  // Merge changes made in other open sidebars since the last refresh.
  const ids = loadFavorites(file);
  if (enabled) ids.add(id);
  else ids.delete(id);
  writeState(file, [...ids]);
  return ids;
}
