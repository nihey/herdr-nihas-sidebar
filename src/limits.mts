export const providers = [
  "Codex",
  "Claude",
  "Agy · Gemini",
  "Agy · Claude/GPT",
] as const;
export type Provider = (typeof providers)[number];
type Window = "5h" | "7d";
type Quota = { left: number; reset?: number };
export type Limits = Partial<Record<Provider, Partial<Record<Window, Quota>>>>;
export type Panel = Limits & {
  codexStatus?:
    "loading" | "cached" | "retrying" | "sign in" | "no CLI" | "no data";
  codexCheckedAt?: number;
  agyCheckedAt?: number;
  claudeCheckedAt?: number;
};

function fraction(left: unknown, reset: unknown): Quota | undefined {
  if (
    typeof left !== "number" ||
    !Number.isFinite(left) ||
    left < 0 ||
    left > 1
  )
    return;
  if (reset == null) return { left };
  if (typeof reset === "number" && Number.isFinite(reset) && reset > 0)
    return { left, reset };
}
function used(value: unknown, reset: unknown) {
  return typeof value === "number"
    ? fraction((100 - value) / 100, reset)
    : undefined;
}
export function codexLimits(reply: {
  rateLimitsByLimitId?: { codex?: RateLimits };
  rateLimits?: RateLimits;
}): Limits {
  const data = reply.rateLimitsByLimitId?.codex ?? reply.rateLimits;
  const limits: Limits["Codex"] = {};
  for (const item of [data?.primary, data?.secondary]) {
    if (!item) continue;
    const period =
      item.windowDurationMins === 300
        ? "5h"
        : item.windowDurationMins === 10080
          ? "7d"
          : null;
    if (period) limits[period] = used(item.usedPercent, item.resetsAt);
  }
  return { Codex: limits };
}
type CodexWindow = {
  usedPercent?: number;
  resetsAt?: number;
  windowDurationMins?: number;
};
type RateLimits = {
  primary?: CodexWindow | null;
  secondary?: CodexWindow | null;
};
type ClaudeWindow = { used_percentage?: number; resets_at?: number };
export function claudeLimits(data?: {
  five_hour?: ClaudeWindow;
  seven_day?: ClaudeWindow;
}) {
  return {
    "5h": used(data?.five_hour?.used_percentage, data?.five_hour?.resets_at),
    "7d": used(data?.seven_day?.used_percentage, data?.seven_day?.resets_at),
  };
}
type Bucket = {
  id: string;
  window: string;
  remaining_fraction?: number;
  reset_time?: string;
};
export function agyLimits(reply: {
  command?: { data?: { groups?: { buckets?: Bucket[] }[] } };
}): Limits {
  const limits: Limits = {};
  for (const group of reply.command?.data?.groups ?? []) {
    for (const b of group.buckets ?? []) {
      const name = b.id?.startsWith("gemini-")
        ? "Agy · Gemini"
        : b.id?.startsWith("3p-")
          ? "Agy · Claude/GPT"
          : null;
      const period =
        b.window === "5h" ? "5h" : b.window === "weekly" ? "7d" : null;
      if (!name || !period) continue;
      const value = fraction(
        b.remaining_fraction,
        b.reset_time ? Date.parse(b.reset_time) / 1000 : undefined,
      );
      if (value) (limits[name] ??= {})[period] = value;
    }
  }
  return limits;
}
export function percent(q: Quota | undefined, now = Date.now() / 1000) {
  if (!q || !fraction(q.left, q.reset) || (q.reset != null && q.reset <= now))
    return "—";
  if (q.left > 0 && q.left < 0.01) return "<1%";
  return Math.round(q.left * 100) + "%";
}

export function quotaRows(
  data: Panel,
  width: number,
  ink: (text: string, color: string, bold: boolean, bg: string) => string,
  demo: boolean,
) {
  const muted = "b6cbd7",
    bg = "213243";
  const col = width >= 38 ? 9 : 6;
  const nameWidth = width - 2 * col - 2;
  const now = Date.now();
  function value(q: Quota | undefined, omitted: boolean) {
    const text = !q && omitted ? "n/a" : percent(q, now / 1000);
    const color =
      text === "—" || text === "n/a"
        ? muted
        : q!.left <= 0.1
          ? "ffa99f"
          : q!.left <= 0.25
            ? "f7ca18"
            : "a2ded0";
    return ink(text.padStart(col), color, false, bg);
  }
  const heading = demo ? "Demo quota left" : "Local quota left";
  return [
    ink(
      " " +
        heading.padEnd(nameWidth) +
        "5h".padStart(col) +
        "7d".padStart(col) +
        " ",
      "89d3ff",
      true,
      bg,
    ),
    ...providers.map((name) => {
      const row = data[name];
      const status = name === "Codex" ? data.codexStatus : undefined;
      const checkedAt =
        name === "Codex"
          ? data.codexCheckedAt
          : name === "Claude"
            ? data.claudeCheckedAt
            : data.agyCheckedAt;
      let label = status ? name + " · " + status : name;
      if (!status && row && checkedAt != null && checkedAt <= now) {
        const seconds = Math.floor((now - checkedAt) / 1000);
        const age =
          seconds < 60 ? seconds + "s" : Math.floor(seconds / 60) + "m";
        const timed = name + " · " + age;
        if (timed.length <= nameWidth) label = timed;
        else if (name.length + 1 + age.length <= nameWidth)
          label = name + " " + age;
      }
      const omitted = name === "Codex" && !!(row?.["5h"] || row?.["7d"]);
      return (
        ink(" " + label.padEnd(nameWidth), muted, false, bg) +
        value(row?.["5h"], omitted) +
        value(row?.["7d"], omitted) +
        ink(" ", muted, false, bg)
      );
    }),
  ];
}
