/**
 * Durable PostgreSQL replication for one application database. Each collection is one access scope.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type Changes,
  type Device,
  type Document,
  type Mutation,
  type Outcome,
  type Pull,
  SyncRejected
} from "@envoyos/sdk/Sync"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"

/**
 * Include this SQL in one immutable application migration. Revisions and receipts survive restarts.
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const migration = `
DO $$ BEGIN
CREATE TABLE sync_streams (
  stream text PRIMARY KEY,
  generation uuid NOT NULL DEFAULT gen_random_uuid(),
  cursor bigint NOT NULL DEFAULT 0
);
CREATE TABLE sync_devices (
  stream text REFERENCES sync_streams, device uuid, principal text NOT NULL,
  checkpoint bigint NOT NULL DEFAULT 0, revoked boolean NOT NULL DEFAULT false,
  PRIMARY KEY (stream,device)
);
CREATE TABLE sync_heads (
  stream text REFERENCES sync_streams, id uuid, revision bigint NOT NULL,
  value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
  projected integer,
  PRIMARY KEY (stream,id), UNIQUE (stream,revision)
);
CREATE TABLE sync_receipts (
  stream text, device uuid, operation uuid, digest bytea NOT NULL, revision bigint NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('accepted','conflict')),
  PRIMARY KEY (stream,device,operation),
  FOREIGN KEY (stream,device) REFERENCES sync_devices
);
END $$`

// Serialize revision assignment with commit. A PostgreSQL sequence can advance past an uncommitted write.
const lock = Effect.fnUntraced(function*(stream: string) {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO sync_streams(stream) VALUES (${stream}) ON CONFLICT DO NOTHING`
  const [cursor] = yield* sql<typeof Changes.Type.cursor>`
    SELECT generation, cursor::float8 AS "offset" FROM sync_streams WHERE stream=${stream} FOR UPDATE`
  return cursor
})

const verify = Effect.fnUntraced(function*(stream: string, principal: string, device: string) {
  const sql = yield* SqlClient.SqlClient
  const [state] = yield* sql<{ revoked: boolean }>`
    SELECT revoked FROM sync_devices WHERE stream=${stream} AND device=${device} AND principal=${principal} FOR UPDATE`
  if (!state) return yield* new SyncRejected({ reason: "UnknownDevice" })
  if (state.revoked) return yield* new SyncRejected({ reason: "Revoked" })
})

const register = Effect.fnUntraced(function*(stream: string, principal: string, device: string) {
  const sql = yield* SqlClient.SqlClient
  const cursor = yield* lock(stream)
  yield* sql`INSERT INTO sync_devices(stream,device,principal) VALUES(${stream},${device},${principal}) ON CONFLICT DO NOTHING`
  yield* verify(stream, principal, device)
  return cursor
})

/**
 * Register an authenticated server-side writer without loading a snapshot.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const enroll = Effect.fn("Sync.enroll")(function*(stream: string, principal: string, device: string) {
  const sql = yield* SqlClient.SqlClient
  return yield* sql.withTransaction(register(stream, principal, device))
})

/**
 * Enroll or resume an authenticated device. A checkpoint acknowledges the previous pull only.
 * Older cursors receive a complete replacement with the latest revision of each record. Each response holds at most
 * `limit` documents in revision order. A full page sets `next`, and a request with `page` continues after it while the
 * stream keeps its generation. A changed generation restarts the replacement.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pull = Effect.fn("Sync.pull")(
  function*(
    stream: string,
    principal: string,
    request: typeof Pull.Type,
    options?: { readonly window?: number | undefined; readonly limit?: number | undefined }
  ) {
    const sql = yield* SqlClient.SqlClient
    const window = options?.window ?? 10_000
    const limit = options?.limit ?? 500
    const { device, cursor: previous, page } = request

    return yield* sql.withTransaction(Effect.gen(function*() {
      const cursor = yield* register(stream, principal, device)

      const continues = page !== undefined && page.generation === cursor.generation
      const reset = !continues && (!previous || previous.generation !== cursor.generation ||
        previous.offset > cursor.offset || cursor.offset - previous.offset > window)
      const start = continues ? page.after : reset || !previous ? 0 : previous.offset
      if (!continues) {
        yield* sql`UPDATE sync_devices SET checkpoint=${start} WHERE stream=${stream} AND device=${device}`
      }

      const documents = yield* sql<typeof Document.Type>`
      SELECT id, revision::float8 AS revision, value FROM sync_heads
      WHERE stream=${stream} AND revision>${start} ORDER BY revision LIMIT ${limit}`
      const next = documents.length === limit ? documents.at(-1)?.revision ?? null : null

      return { cursor, reset, documents, next } satisfies typeof Changes.Type
    }))
  }
)

/**
 * Persist one prevalidated document. Call inside an app transaction to include domain indexes or an outbox.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const push = Effect.fn("Sync.push")(
  function*(stream: string, principal: string, mutation: typeof Mutation.Type) {
    const sql = yield* SqlClient.SqlClient
    const { device, operation, id, base, value } = mutation
    const payload = JSON.stringify(mutation)
    return yield* sql.withTransaction(Effect.gen(function*() {
      const cursor = yield* lock(stream)
      yield* verify(stream, principal, device)
      const [receipt] = yield* sql<{ matches: boolean; revision: number; outcome: "accepted" | "conflict" }>`
      SELECT digest=sha256(convert_to(${payload}::jsonb::text,'UTF8')) AS matches, revision::float8 AS revision,
        outcome
      FROM sync_receipts WHERE stream=${stream} AND device=${device} AND operation=${operation}`
      if (receipt && !receipt.matches) return yield* new SyncRejected({ reason: "ReusedOperation" })
      if (receipt?.outcome === "accepted") {
        return { _tag: "Accepted", operation, revision: receipt.revision } satisfies typeof Outcome.Type
      }

      const [current] = yield* sql<typeof Document.Type>`
      SELECT id,revision::float8 AS revision,value FROM sync_heads WHERE stream=${stream} AND id=${id}`
      // A conflict stays a conflict on replay, against the latest head, so the operation ID can never be accepted
      // later with another base.
      if (receipt || (current?.revision ?? 0) !== base) {
        if (!receipt) {
          yield* sql`
          INSERT INTO sync_receipts(stream,device,operation,digest,revision,outcome)
          VALUES(${stream},${device},${operation},sha256(convert_to(${payload}::jsonb::text,'UTF8')),${
            current?.revision ?? 0
          },'conflict')`
        }
        return { _tag: "Conflict", attempted: mutation, current: current ?? null } satisfies typeof Outcome.Type
      }
      if (!current && value === null) return yield* new SyncRejected({ reason: "InvalidDocument" })

      const revision = cursor.offset + 1
      yield* sql`UPDATE sync_streams SET cursor=${revision} WHERE stream=${stream}`
      yield* sql`
      INSERT INTO sync_heads(stream,id,revision,value) VALUES(${stream},${id},${revision},${
        JSON.stringify(value)
      }::jsonb)
      ON CONFLICT(stream,id) DO UPDATE SET revision=excluded.revision,value=excluded.value,updated_at=now(),projected=null`
      yield* sql`
      INSERT INTO sync_receipts(stream,device,operation,digest,revision,outcome)
      VALUES(${stream},${device},${operation},sha256(convert_to(${payload}::jsonb::text,'UTF8')),${revision},'accepted')`
      return { _tag: "Accepted", operation, revision } satisfies typeof Outcome.Type
    }))
  }
)

/**
 * Inspect device checkpoints in an authenticated principal's scope.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const devices = Effect.fn("Sync.devices")(function*(stream: string, principal: string) {
  const sql = yield* SqlClient.SqlClient
  return yield* sql<typeof Device.Type>`
    SELECT device,checkpoint::float8 AS checkpoint,revoked FROM sync_devices
    WHERE stream=${stream} AND principal=${principal} ORDER BY device`
})

/**
 * Fence a device's future pushes, pulls and receipt replays. Host session revocation remains separate.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revoke = Effect.fn("Sync.revoke")(function*(stream: string, principal: string, device: string) {
  const sql = yield* SqlClient.SqlClient
  const result = yield* sql`UPDATE sync_devices SET revoked=true
    WHERE stream=${stream} AND principal=${principal} AND device=${device} RETURNING device`
  if (!result.length) return yield* new SyncRejected({ reason: "UnknownDevice" })
})
