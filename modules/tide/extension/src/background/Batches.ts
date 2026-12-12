// The upload policy, as pure decisions: which records the background keeps, how many go in a batch, and how long it
// waits after a failed upload.
import { MAX_BATCH_RECORDS } from "@envoyos/tide-domain/capture/Capture"
import type { PageRecord } from "../capture/PageRecord.ts"
import type { Settings } from "../shared/Settings.ts"

/** A batch's limits: tide takes at most 5000 records and 8 MB gzipped; JSON gzips to a tenth or less. */
export const BATCH_LIMITS = { records: MAX_BATCH_RECORDS, bytes: 16_000_000 } as const

/** The queue's limit while tide can't be reached: past it the oldest records go. */
export const QUEUE_LIMIT_BYTES = 512_000_000

/** Analytics pages, captured only while `captureAnalytics` is on. */
const ANALYTICS = new Set([
  "contentPageQuery",
  "accountOverviewDailyQuery",
  "audienceOverviewDataQuery",
  "mediaMetricsQuery",
  "videoListProviderQuery",
  "liveOverviewProviderQuery",
  "spacesOverviewProviderQuery"
])

/** Whether `operation` is a page of X's analytics. */
export const isAnalytics = (operation: string): boolean => ANALYTICS.has(operation)

/**
 * Whether `record` is kept under `settings`: nothing while paused, and only what the capture toggles allow. Reports of
 * operations tide doesn't read always are: they hold only names, and are how tide learns X renamed one.
 */
export const isWanted = (record: PageRecord, settings: Settings): boolean => {
  if (settings.paused) return false
  if (record.kind === "unknown") return true
  if (record.kind !== "response") return settings.captureInterface
  return settings.captureAnalytics || !isAnalytics(record.operation)
}

/**
 * How many of `sizes` (the queued records' sizes in bytes, oldest first) the next batch takes: as many as fit in
 * `limits`, and always at least one, so a record larger than the limit still goes (alone).
 */
export const batchSize = (
  sizes: ReadonlyArray<number>,
  limits: { readonly records: number; readonly bytes: number }
) => {
  let bytes = 0
  let taken = 0
  for (const size of sizes) {
    if (taken === limits.records || (taken > 0 && bytes + size > limits.bytes)) break
    bytes += size
    taken += 1
  }
  return taken
}

const FIRST_RETRY_MS = 30_000
const LAST_RETRY_MS = 30 * 60_000

/**
 * How long to wait before trying again after `failures` failed uploads in a row: 30 seconds, doubling to at most 30
 * minutes, each time somewhere between half and all of it (`random` in [0, 1)) so browsers don't retry together.
 */
export const retryDelay = (failures: number, random: number): number => {
  const ceiling = Math.min(LAST_RETRY_MS, FIRST_RETRY_MS * 2 ** Math.max(0, failures - 1))
  return Math.round(ceiling / 2 + (ceiling / 2) * random)
}
