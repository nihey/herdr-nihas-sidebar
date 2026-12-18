import { claudeLimits } from "./limits.mts";
import { statePath, writeState } from "./state.mts";

// Receive Claude Code's status line JSON. With --pipe, pass it through
// unchanged to the existing renderer. Only numeric quota data is saved.
const pipe = process.argv[2] === "--pipe" && !process.stdout.isTTY;
const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const input = Buffer.concat(chunks);
try {
  const limits = claudeLimits(JSON.parse(input.toString()).rate_limits);
  if (limits["5h"] || limits["7d"])
    writeState(statePath("herdr-sidebar", "limits", "claude.json"), {
      at: Date.now(),
      limits,
    });
} catch {
  /* A failed quota update must not interrupt the existing status line. */
}
if (pipe) process.stdout.write(input);
