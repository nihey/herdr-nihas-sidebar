export type View = "all" | "needs" | "running";
type Item = { state: readonly [string, ...unknown[]]; offline?: boolean };

export function matchesView(t: Item, view: View) {
  if (view === "all") return true;
  if (t.offline) return false;
  if (view === "running") return t.state[0] === "working";
  return t.state[0] === "blocked" || t.state[0] === "done";
}

// Use the same one-based cell positions for painting and mouse selection.
export function filterTabs(items: Item[], width: number) {
  const views: View[] = ["all", "needs", "running"];
  const counts = views.map(
    (v) => items.filter((t) => matchesView(t, v)).length,
  );
  function layout(names: string[], gap: number) {
    let col = 1;
    return views.map((view, i) => {
      const text =
        " " +
        names[i] +
        " " +
        (counts[i] > 9999 ? "999+" : String(counts[i])) +
        " ";
      const start = col + gap;
      col = start + text.length;
      return { view, text, start, end: col - 1 };
    });
  }
  for (const tabs of [
    layout(["All", "Needs you", "Running"], 1),
    layout(["All", "Needs", "Running"], 0),
    layout(["All", "Ask", "Run"], 0),
  ])
    if (tabs[2].end <= width) return tabs;
  return layout(["All", "!", "Run"], 0);
}
