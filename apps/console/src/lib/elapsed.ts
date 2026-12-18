/**
 * Compact elapsed times shared by recovery evidence and execution queues.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export function elapsedSeconds(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "—"
  if (seconds < 60) return Math.round(seconds) + "s"
  if (seconds < 3600) return Math.floor(seconds / 60) + "m " + Math.floor(seconds % 60) + "s"
  if (seconds < 86400) return Math.floor(seconds / 3600) + "h " + Math.floor(seconds % 3600 / 60) + "m"
  return Math.floor(seconds / 86400) + "d " + Math.floor(seconds % 86400 / 3600) + "h"
}

/** @internal */
export function attemptDuration(ms: number) {
  if (ms < 1000) return ms + " ms"
  if (ms < 60000) return Number((ms / 1000).toFixed(1)) + " s"
  return Math.floor(ms / 60000) + "m " + Math.floor(ms / 1000 % 60) + "s"
}
