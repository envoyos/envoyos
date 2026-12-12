// Capture batches for tests, from @envoyos/tide-x's fixtures (real X responses and browsing records), as the extension
// uploads them.
import type { CaptureBatch } from "@envoyos/tide-domain/capture/Capture"
import type { CaptureId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import { readFileSync } from "node:fs"
import * as Path from "node:path"
import { gzipSync } from "node:zlib"
import { fromUUID } from "typeid-js"
import { type ReadCapture, readCapture } from "../../src/modules/capture/Readings.ts"

const xFixtures = Path.join(import.meta.dirname, "../../../x/test/fixtures")

const folderOf = (operation: string) => operation.replace(/^\//, "").replaceAll("/", "_")

const fixture = (operation: string): { variables?: Record<string, unknown>; requestBody?: unknown; body: unknown } =>
  JSON.parse(readFileSync(Path.join(xFixtures, folderOf(operation), "1.json"), "utf8"))

/** The body of @envoyos/tide-x's fixture for `operation`, as JSON text. */
export const xResponse = (operation: string): string => JSON.stringify(fixture(operation).body, null, 2)

/** The X account the test captures are signed in as: `@viewer_one`. */
export const VIEWER = { id: "1100000000000000001", handle: "viewer_one" }

type CaptureRecord = CaptureBatch["records"][number]

/**
 * A response record of `operation`, from its fixture (what the request asked, and the body), signed in as `viewer`
 * (none: signed out), at `capturedAt` (ms).
 */
export const responseRecord = (operation: string, options: {
  readonly body?: string
  readonly variables?: Record<string, unknown>
  readonly viewer?: { readonly id: string; readonly handle?: string } | null
  readonly capturedAt?: number
} = {}): CaptureRecord => {
  const viewer = options.viewer === undefined ? VIEWER : options.viewer
  const recorded = options.body === undefined ? fixture(operation) : undefined
  const variables = options.variables ?? recorded?.variables
  return {
    kind: "response",
    operation,
    method: "GET",
    status: 200,
    body: options.body ?? JSON.stringify(recorded!.body),
    ...(variables === undefined ? {} : { variables }),
    ...(recorded?.requestBody === undefined ? {} : { requestBody: recorded.requestBody }),
    capturedAt: options.capturedAt ?? Date.UTC(2026, 11, 9, 10),
    viewerId: viewer?.id ?? null,
    ...(viewer?.handle === undefined ? {} : { viewerHandle: viewer.handle })
  } as CaptureRecord
}

/** The real browsing records of `kind` from @envoyos/tide-x's fixtures, signed in as `viewer`. */
export const browsingRecords = (kind: "seen" | "ui" | "nav", viewer = VIEWER): ReadonlyArray<CaptureRecord> =>
  (JSON.parse(readFileSync(Path.join(xFixtures, "records", `${kind}.json`), "utf8")) as Array<Record<string, unknown>>)
    .map((record) => ({ ...record, viewerId: viewer.id }) as CaptureRecord)

/** A batch of `records`, as the server reads it once decoded. */
export const batchOf = (records: ReadonlyArray<CaptureRecord>): CaptureBatch => ({
  batchId: crypto.randomUUID() as CaptureBatch["batchId"],
  extension: "0.1.0-test",
  records
})

/** A batch of `records`, gzipped as the extension uploads it. */
export const upload = (records: ReadonlyArray<CaptureRecord>, batchId = crypto.randomUUID()): Uint8Array =>
  gzipSync(JSON.stringify({ batchId, extension: "0.1.0-test", records }))

/** When the test captures arrived: an hour after they were captured. */
export const RECEIVED_AT = DateTime.makeUnsafe(Date.UTC(2026, 11, 9, 11))

/** `records` read as a capture that arrived at {@link RECEIVED_AT}, each at its place in the batch. */
export const readOf = (records: ReadonlyArray<CaptureRecord>): ReadCapture =>
  readCapture(records.map((record, index) => ({ index, record })), { receivedAt: RECEIVED_AT })

/** A capture id made at `ms`: its UUIDv7 starts with that time in milliseconds, as every capture id's does. */
export const captureIdAt = (ms: number): CaptureId =>
  fromUUID(
    `${ms.toString(16).padStart(12, "0")}70008000000000000000`.replace(
      /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
      "$1-$2-$3-$4-$5"
    ),
    "capture"
  ).toString() as CaptureId

/** Any batch envelope, gzipped as the extension uploads one: for batches tide must read leniently. */
export const uploadOf = (envelope: unknown): Uint8Array => gzipSync(JSON.stringify(envelope))
