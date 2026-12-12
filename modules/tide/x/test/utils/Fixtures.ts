// Reads @envoyos/tide-x's fixtures (made from real captures by `node scripts/bin.ts x-fixtures`).
import { RawTweet } from "@envoyos/tide-x/Raw"
import * as Schema from "effect/Schema"
import { readFileSync } from "node:fs"
import * as Path from "node:path"

const fixtures = Path.join(import.meta.dirname, "../fixtures")

/**
 * Which of X's shapes a fixture holds: `older` (posts in `legacy`, the captures up to 2026-12-09, at the folder's top)
 * or `current` (posts in `details`, `counts` and the rest, from 2026-12-11, in `current/`).
 */
export type Shape = "older" | "current"

const folderOf = (shape: Shape) => shape === "current" ? Path.join(fixtures, "current") : fixtures

/** A response as its fixture holds it: what the request asked, and the body X answered. */
export interface ResponseFixture {
  readonly variables?: Record<string, unknown>
  readonly requestBody?: unknown
  readonly body: unknown
}

// REST paths are folders of their own: `/1.1/friendships/create.json` → `1.1_friendships_create.json`.
const operationFolder = (operation: string) => operation.replace(/^\//, "").replaceAll("/", "_")

/** `operation`'s fixture `n` in X's `shape`: the request and the response. */
export const responseRecordFixture = (operation: string, n = 1, shape: Shape = "older"): ResponseFixture =>
  JSON.parse(readFileSync(Path.join(folderOf(shape), operationFolder(operation), `${n}.json`), "utf8"))

/** The response body of `operation`'s fixture `n` in X's `shape`. */
export const responseFixture = (operation: string, n = 1, shape: Shape = "older"): unknown =>
  responseRecordFixture(operation, n, shape).body

/** The raw post of kind `name` (`posts/<name>.json`) in X's `shape`, decoded as X sends it. */
export const postFixture = (name: string, shape: Shape = "older"): RawTweet =>
  Schema.decodeUnknownSync(RawTweet)(
    JSON.parse(readFileSync(Path.join(folderOf(shape), "posts", `${name}.json`), "utf8"))
  )

/** The browsing records of `kind` (`seen`, `ui`, `nav`) the fixtures hold, in the order they came. */
export const recordsFixture = (kind: "seen" | "ui" | "nav"): ReadonlyArray<Record<string, unknown>> =>
  JSON.parse(readFileSync(Path.join(fixtures, "records", `${kind}.json`), "utf8"))
