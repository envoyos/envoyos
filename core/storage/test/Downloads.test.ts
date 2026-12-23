/**
 * How a download answers a `Range` header, so the managed route and the local disk route agree on every form.
 */
import { assert, it } from "@effect/vitest"

import { byteRange } from "../src/Downloads.ts"

const etag = "\"abc\""

it.each(
  [
    { name: "no header", header: undefined, size: 10, expected: { _tag: "Full" } },
    { name: "a first and last byte", header: "bytes=2-5", size: 10, expected: { _tag: "Partial", start: 2, end: 5 } },
    { name: "an open end", header: "bytes=4-", size: 10, expected: { _tag: "Partial", start: 4, end: 9 } },
    {
      name: "a last byte past the end",
      header: "bytes=4-99",
      size: 10,
      expected: { _tag: "Partial", start: 4, end: 9 }
    },
    { name: "a suffix", header: "bytes=-3", size: 10, expected: { _tag: "Partial", start: 7, end: 9 } },
    {
      name: "a suffix longer than the file",
      header: "bytes=-50",
      size: 10,
      expected: { _tag: "Partial", start: 0, end: 9 }
    },
    { name: "an empty suffix", header: "bytes=-0", size: 10, expected: { _tag: "Unsatisfiable" } },
    { name: "a first byte at the end", header: "bytes=10-", size: 10, expected: { _tag: "Unsatisfiable" } },
    { name: "any range of an empty file", header: "bytes=0-", size: 0, expected: { _tag: "Unsatisfiable" } },
    { name: "a last byte before the first", header: "bytes=5-2", size: 10, expected: { _tag: "Full" } },
    { name: "several ranges", header: "bytes=0-1,4-5", size: 10, expected: { _tag: "Full" } },
    { name: "no offsets", header: "bytes=-", size: 10, expected: { _tag: "Full" } },
    { name: "another unit", header: "items=0-1", size: 10, expected: { _tag: "Full" } }
  ] as const
)("answers $name", ({ header, size, expected }) => {
  assert.deepStrictEqual(byteRange(header, size), expected)
})

it("sends the whole file when If-Range names another version", () => {
  assert.deepStrictEqual(byteRange("bytes=0-1", 10, { ifRange: "\"other\"", etag }), { _tag: "Full" })
  assert.deepStrictEqual(byteRange("bytes=0-1", 10, { ifRange: "Tue, 22 Dec 2026 10:00:00 GMT", etag }), {
    _tag: "Full"
  })
  assert.deepStrictEqual(byteRange("bytes=0-1", 10, { ifRange: etag, etag }), { _tag: "Partial", start: 0, end: 1 })
})
