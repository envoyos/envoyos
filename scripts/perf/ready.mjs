/**
 * Wait inside the benchmark Tide container until its health endpoint reports ready, for up to 12 seconds.
 */
import { setTimeout as pause } from "node:timers/promises"

for (let attempt = 0; attempt < 60; attempt++) {
  const response = await fetch("http://127.0.0.1:4100/health", { signal: AbortSignal.timeout(1000) }).catch(() => null)
  if (response?.ok && (await response.json()).ready) process.exit(0)

  await pause(200)
}

throw Error("Tide was not ready")
