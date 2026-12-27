/**
 * How the data pages name and group uploads and the work done on them.
 * @stability unstable
 * @since 0.0.1
 */
import type { UploadActivity } from "@envoyos/api/Dashboard"

import { humanize } from "../../../lib/humanize.ts"

/**
 * One upload in progress, or one processing job.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Upload = typeof UploadActivity.Type

const jobNames: Readonly<Record<string, string>> = {
  ocr: "Text recognition",
  pdf: "PDF pages",
  scan: "Virus scan",
  thumbnail: "Thumbnail"
}

/**
 * The name a row shows: the file for an upload, the kind of work for a job.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function activityName(row: Upload) {
  return row.section === "Transfer" ? row.name : jobNames[row.kind] ?? humanize(row.kind)
}

/**
 * When the row last changed, in Unix milliseconds: an upload's start or a job's last attempt.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function activityTime(row: Upload) {
  return row.section === "Transfer" ? row.created : row.updated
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
 * Whether the row's name, app, state, or a job's kind or engine contains `query`, which is lower case.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function matchesUpload(row: Upload, query: string) {
  const words = [activityName(row), row.app, row.state]
  if (row.section === "Processing") words.push(row.kind, row.implementation)

  return words.join(" ").toLowerCase().includes(query)
}
