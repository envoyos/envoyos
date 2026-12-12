// How Settings words capture health beyond each account: what X changed, requests tide doesn't know, how long raw
// captures are kept, and rebuilds.
import type { Rebuild } from "@envoyos/tide-domain/capture/Rebuild"

/** How long raw captures can be kept, as Settings offers it: forever first, the default. */
export const RETENTIONS: ReadonlyArray<{ readonly days: number | null; readonly label: string }> = [
  { days: null, label: "Forever" },
  { days: 365, label: "A year" },
  { days: 90, label: "90 days" },
  { days: 30, label: "30 days" }
]

/** A retention as said: "Forever", "90 days", or the days when Settings doesn't offer it ("45 days"). */
export const retentionWords = (days: number | null): string =>
  RETENTIONS.find((each) => each.days === days)?.label ?? `${days} days`

/** What a rebuild read, as a sentence: "120 of 300 captures read, 2 failed." or a dry run's sample. */
export const rebuildWords = (rebuild: Pick<Rebuild, "dryRun" | "done" | "total" | "failed" | "status">): string => {
  const read = `${rebuild.done} of ${rebuild.total} ${rebuild.total === 1 ? "capture" : "captures"} ${
    rebuild.dryRun ? "tried" : "read"
  }`
  const failed = rebuild.failed === 0 ? "" : `, ${rebuild.failed} failed`
  return `${read}${failed}.`
}

/**
 * What a dry run found, as a sentence: the rows it would add and change in the tables it touched, and the failures
 * before and after. "Would add 120 posts and 30 people, change 4 posts. Failures: 643 now, 0 after."
 */
export const reportWords = (report: NonNullable<Rebuild["report"]>): string => {
  const tables = Object.entries(report.tables)
  const added = tables.filter(([, change]) => change.added > 0).map(([name, change]) => `${change.added} ${name}`)
  const changed = tables.filter(([, change]) => change.changed > 0).map(([name, change]) => `${change.changed} ${name}`)
  const parts = [
    added.length === 0 ? null : `add ${added.join(", ")}`,
    changed.length === 0 ? null : `change ${changed.join(", ")}`
  ].filter((part) => part !== null)
  const would = parts.length === 0 ? "Would change nothing." : `Would ${parts.join(" and ")}.`
  return `${would} Failures: ${report.failuresBefore} now, ${report.failuresAfter} after.`
}
