// A download of kept records: one JSON record per line, gzipped, as `pnpm preview:record` reads it
// (`apps/server/src/bin/record-preview.ts` gunzips each `*.ndjson.gz`, splits lines and parses each record). Records are
// encoded and compressed page by page as they are read, so a large range never sits in memory as text.
import type { CaptureRecord } from "../background/Queue.ts"

/** A finished download: the gzipped file, how many records it holds, and when the first and last were captured. */
export interface Exported {
  readonly blob: Blob
  readonly records: number
  readonly first: number
  readonly last: number
}

// `2026-12-11T09:05:12.345Z` as `2026-12-11T09-05-12Z`: no colons, which file systems refuse.
const stampOf = (at: number) => `${new Date(at).toISOString().slice(0, 19).replaceAll(":", "-")}Z`

/** The file's name, from when its first and last records were captured: `tide-capture-<from>-<to>.ndjson.gz`. */
export const exportFileName = (first: number, last: number): string =>
  `tide-capture-${stampOf(first)}-${stampOf(last)}.ndjson.gz`

/** Encodes `pages` (oldest first) into a gzipped file; `undefined` when they hold no record. */
export const exportRecords = async (
  pages: AsyncIterable<ReadonlyArray<CaptureRecord>>
): Promise<Exported | undefined> => {
  const encoder = new TextEncoder()
  const iterator = pages[Symbol.asyncIterator]()
  let records = 0
  let first = Number.POSITIVE_INFINITY
  let last = Number.NEGATIVE_INFINITY

  const lines = new ReadableStream<BufferSource>({
    async pull(controller) {
      // A pull that enqueues nothing isn't followed by another: empty pages are skipped here.
      let page = await iterator.next()
      while (page.done !== true && page.value.length === 0) page = await iterator.next()
      if (page.done === true) return controller.close()
      let text = ""
      for (const record of page.value) {
        text += `${JSON.stringify(record)}\n`
        records += 1
        first = Math.min(first, record.capturedAt)
        last = Math.max(last, record.capturedAt)
      }
      controller.enqueue(encoder.encode(text))
    }
  })

  const blob = await new Response(lines.pipeThrough(new CompressionStream("gzip"))).blob()
  return records === 0 ? undefined : { blob: blob.slice(0, blob.size, "application/gzip"), records, first, last }
}
