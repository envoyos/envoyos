// Capture records for the background's tests: small, stamped as the background stamps them.
import type { CaptureRecord } from "../../src/background/Queue.ts"

/** A page opened at `url` by X account `viewerId`. */
export const opened = (url: string, viewerId: string | null = "42"): CaptureRecord =>
  ({ kind: "nav", url, how: "pushState", capturedAt: Date.UTC(2026, 11, 9, 10), viewerId }) as CaptureRecord
