import { assert, describe, it } from "@effect/vitest"
import { gunzipSync } from "node:zlib"
import { exportFileName, exportRecords } from "../../../src/archive/Export.ts"
import type { CaptureRecord } from "../../../src/background/Queue.ts"

const opened = (url: string, capturedAt: number) =>
  ({ kind: "nav", url, how: "pushState", capturedAt, viewerId: "42" }) as CaptureRecord

async function* pagesOf(...pages: ReadonlyArray<ReadonlyArray<CaptureRecord>>) {
  yield* pages
}

describe("exportRecords", () => {
  it("records over several pages: one gzipped line per record, read back as preview:record reads them", async () => {
    const records = [
      opened("https://x.com/home", Date.UTC(2026, 11, 11, 9, 5, 12)),
      { ...opened("https://x.com/a", Date.UTC(2026, 11, 11, 9, 6)), viewerHandle: "envoy1084" } as CaptureRecord,
      opened("https://x.com/\n\"quoted\"", Date.UTC(2026, 11, 11, 10, 12, 40))
    ]

    const exported = await exportRecords(pagesOf([records[0]!], [], records.slice(1)))
    const text = gunzipSync(new Uint8Array(await exported!.blob.arrayBuffer())).toString("utf8")
    const lines = text.split("\n").filter((line) => line.trim() !== "").map((line) => JSON.parse(line))

    assert.deepStrictEqual(lines, records)
    assert.deepStrictEqual(
      { records: exported!.records, first: exported!.first, last: exported!.last },
      { records: 3, first: Date.UTC(2026, 11, 11, 9, 5, 12), last: Date.UTC(2026, 11, 11, 10, 12, 40) }
    )
  })

  it("no records: no file", async () => {
    assert.strictEqual(await exportRecords(pagesOf([], [])), undefined)
  })
})

describe("exportFileName", () => {
  it("names the file from its first and last records, without colons", () => {
    assert.strictEqual(
      exportFileName(Date.UTC(2026, 11, 11, 9, 5, 12, 345), Date.UTC(2026, 11, 11, 10, 12, 40)),
      "tide-capture-2026-12-11T09-05-12Z-2026-12-11T10-12-40Z.ndjson.gz"
    )
  })
})
