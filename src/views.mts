export type View = "all" | "needs" | "running" | "starred";
type Item = {
  state: readonly [string, ...unknown[]];
  offline?: boolean;
  starred?: boolean;
};

export function matchesView(t: Item, view: View) {
  if (view === "all") return true;
  if (view === "starred") return !!t.starred;
  if (t.offline) return false;
  if (view === "running") return t.state[0] === "working";
  return t.state[0] === "blocked" || t.state[0] === "done";
}

// Use the same one-based cell positions for painting and mouse selection.
export function filterTabs(items: Item[], width: number) {
  const views: View[] = ["all", "needs", "running", "starred"];
  const counts = views.map(
    (v) => items.filter((t) => matchesView(t, v)).length,
  );
  function layout(names: string[], gap: number, compact = false) {
    let col = 1;
    return views.map((view, i) => {
      const count = counts[i];
      const value =
        compact && count > 99 ? "99+" : count > 9999 ? "999+" : String(count);
      const text = " " + names[i] + " " + value + (compact ? "" : " ");
      const start = col + gap;
      col = start + text.length;
      return { view, text, start, end: col - 1 };
    });
  }
  for (const tabs of [
    layout(["All", "Needs you", "Running", "★ Starred"], 1),
    layout(["All", "Needs you", "Running", "★"], 1),
    layout(["All", "Needs", "Running", "★"], 0),
    layout(["All", "Ask", "Run", "★"], 0),
    layout(["All", "!", "Run", "★"], 0),
  ])
    if (tabs[3].end <= width) return tabs;
  return layout(["All", "!", "Run", "★"], 0, true);
}
