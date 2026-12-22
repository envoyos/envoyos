/**
 * How the Uploads page names and groups transfers and processing jobs.
 * @stability unstable
 * @since 0.0.1
 */
import type { UploadActivity } from "@envoyos/api/Dashboard"

import { humanize } from "../../../lib/humanize.ts"

/**
 * One transfer or processing job.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Upload = typeof UploadActivity.Type

/**
 * The name a row shows: the file for a transfer, the processing kind for a job.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function activityName(row: Upload) {
  if (row.section === "Transfer") return row.name
  if (row.kind === "ocr") return "OCR"
  if (row.kind === "pdf") return "PDF rendering"

  return humanize(row.kind)
}

/**
 * Whether a processing job retries, was rejected or failed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function needsAttention(row: Upload) {
  return row.section === "Processing" && (row.state === "retry" || row.state === "rejected" || row.state === "failed")
}

/**
 * The second line of a row: the expiry of a transfer, the processor and version of a job.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function activityDetail(row: Upload) {
  return row.section === "Transfer" ? "File upload" : row.implementation + " v" + row.version
}
