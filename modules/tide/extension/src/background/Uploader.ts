// Uploading: queueing what the recorder stamped, uploading it in batches, checking the token, and where uploads
// stand. Its state lives in `chrome.storage.local` (`uploader`), so the service worker can stop
// at any time and pick up where it was.
import { EXTENSION_SCOPES } from "@envoyos/tide-domain/Auth"
import type { PairingCode } from "@envoyos/tide-domain/devices/Pairing"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Semaphore from "effect/Semaphore"
import { readSettings, serverOrigin, type Settings, writeSettings } from "../shared/Settings.ts"
import type {
  Connection as ConnectionState,
  Identity,
  PairOutcome,
  TestOutcome,
  UploadStatus
} from "../shared/Status.ts"
import { BATCH_LIMITS, QUEUE_LIMIT_BYTES, retryDelay } from "./Batches.ts"
import { type CaptureRecord, type PendingBatch, Queue } from "./Queue.ts"
import { type Connection, Tide } from "./Tide.ts"

/** Uploading starts early once this much is queued, rather than waiting for the next alarm. */
const UPLOAD_EARLY_BYTES = 2_000_000

/** At most this many batches go up in one sync: the rest wait for the next alarm. */
const BATCHES_PER_SYNC = 20

interface UploaderState {
  /** Every connection records were queued under, by id; `current` is the one new records go to. */
  readonly connections: Record<string, Connection>
  readonly current: string | null
  /** Connections tide refused the token of: nothing is uploaded with them. */
  readonly rejected: ReadonlyArray<string>
  readonly connection: ConnectionState
  readonly identity: Identity | null
  readonly failures: number
  readonly retryAt: number | null
  readonly lastUpload: UploadStatus["lastUpload"]
  readonly lastError: UploadStatus["lastError"]
  /** After tide found a batch too large, the next batches hold at most this many records. */
  readonly batchRecords: number | null
}

const NO_STATE: UploaderState = {
  connections: {},
  current: null,
  rejected: [],
  connection: "none",
  identity: null,
  failures: 0,
  retryAt: null,
  lastUpload: null,
  lastError: null,
  batchRecords: null
}

const KEY = "uploader"

const readState = Effect.promise(async () => ({
  ...NO_STATE,
  ...((await chrome.storage.local.get(KEY))[KEY] as Partial<UploaderState> | undefined)
}))

const writeState = (state: UploaderState) => Effect.promise(() => chrome.storage.local.set({ [KEY]: state }))

const gzip = (text: string) =>
  Effect.promise(async () =>
    new Uint8Array(
      await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()
    )
  )

export class Uploader extends Context.Service<Uploader, {
  /** Queues stamped records under the current connection; none without one. */
  readonly enqueue: (records: ReadonlyArray<CaptureRecord>) => Effect.Effect<void>
  /** Uploads what is queued, unless offline; `force` ignores a pending retry delay (the popup's "Upload now"). */
  readonly sync: (force: boolean) => Effect.Effect<void>
  /** Takes up the settings: a new server or token is a new connection, checked against tide at once unless offline. */
  readonly configure: (settings: Settings) => Effect.Effect<void>
  /** Redeems a pairing code at `serverUrl`: the token it gives becomes the connection, and what is queued goes up. */
  readonly pair: (serverUrl: string, code: PairingCode) => Effect.Effect<PairOutcome>
  readonly status: Effect.Effect<UploadStatus>
  /** The connection in use and whose it is, once tide took its token; `null` before, or once tide refused it. */
  readonly current: Effect.Effect<
    { readonly id: string; readonly connection: Connection; readonly identity: Identity } | null
  >
}>()("@envoyos/tide-extension/Uploader") {
  static readonly layer = Layer.effect(
    Uploader,
    Effect.gen(function*() {
      const queue = yield* Queue
      const tide = yield* Tide
      const syncing = yield* Semaphore.make(1)
      const version = chrome.runtime.getManifest().version

      const test = Effect.fn("Uploader.test")(function*(connection: Connection) {
        const client = yield* tide.client(connection)
        return yield* client.devices.me().pipe(
          Effect.map((identity): TestOutcome =>
            !EXTENSION_SCOPES.every((scope) => identity.device.scopes.includes(scope)) ? { connection: "rejected" } : ({
              connection: "connected",
              identity: {
                userName: identity.user.name,
                deviceName: identity.device.name,
                scopes: identity.device.scopes,
                accounts: identity.accounts.map(({ handle, id, verified, xUserId }) => ({
                  id,
                  handle,
                  verified,
                  xUserId
                }))
              }
            })
          ),
          Effect.catchTags({
            Unauthenticated: () => Effect.succeed<TestOutcome>({ connection: "rejected" }),
            Forbidden: () => Effect.succeed<TestOutcome>({ connection: "rejected" })
          }),
          Effect.catch(() => Effect.succeed<TestOutcome>({ connection: "unreachable" }))
        )
      })

      const check = Effect.fn("Uploader.check")(function*(id: string, connection: Connection) {
        const outcome = yield* test(connection)
        const state = yield* readState
        if (state.current !== id) return
        yield* writeState({
          ...state,
          connection: outcome.connection,
          // Unreachable says nothing new about whose token it is: the last answer stands.
          identity: outcome.connection === "connected"
            ? outcome.identity
            : outcome.connection === "rejected"
            ? null
            : state.identity,
          rejected: outcome.connection === "rejected"
            ? [...new Set([...state.rejected, id])]
            : state.rejected.filter((rejected) => rejected !== id)
        })
      })

      const configure = Effect.fn("Uploader.configure")(function*(settings: Settings) {
        const state = yield* readState
        const serverUrl = serverOrigin(settings.serverUrl)
        if (serverUrl === undefined || settings.token === null) {
          return yield* writeState({ ...state, current: null, connection: "none", identity: null })
        }
        const existing = Object.entries(state.connections).find(([, connection]) =>
          connection.serverUrl === serverUrl && connection.token === settings.token
        )?.[0]
        const id = existing ?? crypto.randomUUID()
        yield* writeState({
          ...state,
          connections: { ...state.connections, [id]: { serverUrl, token: settings.token } },
          current: id,
          connection: "checking",
          identity: id === state.current ? state.identity : null,
          failures: 0,
          retryAt: null,
          lastError: null
        })
        // Offline sends nothing, not even this check: it runs when offline is turned off.
        if (!settings.offline) yield* check(id, { serverUrl, token: settings.token })
      })

      const enqueue = Effect.fn("Uploader.enqueue")(function*(records: ReadonlyArray<CaptureRecord>) {
        const state = yield* readState
        if (state.current === null || records.length === 0) return
        yield* queue.add(state.current, records)
        if ((yield* queue.totals).bytes >= UPLOAD_EARLY_BYTES) yield* sync(false)
      })

      // Uploads one batch and records what came of it; `false` when uploading should stop for now.
      const upload = Effect.fnUntraced(function*(batch: PendingBatch, state: UploaderState) {
        const connection = state.connections[batch.connection]
        const rejected = state.rejected.includes(batch.connection)
        // Records under a token tide refused, from before the next pairing, can never go up.
        if (connection === undefined || (rejected && batch.connection !== state.current)) {
          yield* queue.complete(batch.batchId)
          return true
        }
        if (rejected) return false

        const client = yield* tide.client(connection)
        const body = yield* gzip(
          JSON.stringify({ batchId: batch.batchId, extension: version, sentAt: Date.now(), records: batch.records })
        )
        const now = Date.now()
        return yield* client.ingest.upload({ payload: body }).pipe(
          Effect.flatMap((receipt) =>
            Effect.gen(function*() {
              yield* queue.complete(batch.batchId)
              yield* writeState({
                ...(yield* readState),
                failures: 0,
                retryAt: null,
                lastError: null,
                batchRecords: null,
                connection: batch.connection === state.current ? "connected" : state.connection,
                lastUpload: { at: now, kept: receipt.kept }
              })
              return true
            })
          ),
          Effect.catchTags({
            Unauthenticated: () => refuse(batch.connection, "tide refused this device. Pair it again with a new code."),
            Forbidden: () =>
              refuse(batch.connection, "This device can't upload captures. Pair it again with a new code."),
            InvalidRequest: (error) =>
              // Too much in one batch: sent again in halves, as for a 413.
              error.problem === "outOfRange" && batch.records.length > 1
                ? Effect.as(halve(batch), true)
                // A batch tide can't read never will be: it goes, so the ones after it can.
                : Effect.as(
                  Effect.andThen(
                    queue.complete(batch.batchId),
                    fail("tide couldn't read a batch, so it was dropped.", 0)
                  ),
                  true
                )
          }),
          Effect.catch((error) => {
            if (error._tag === "HttpClientError" && error.response?.status === 413) return Effect.as(halve(batch), true)
            return Effect.as(fail("Can't reach tide.", state.failures + 1), false)
          })
        )
      })

      // The batch goes back to the queue, and the next ones hold half as many records.
      const halve = Effect.fnUntraced(function*(batch: PendingBatch) {
        yield* queue.release(batch.batchId)
        const latest = yield* readState
        yield* writeState({ ...latest, batchRecords: Math.max(1, Math.floor(batch.records.length / 2)) })
      })

      const fail = Effect.fnUntraced(function*(message: string, failures: number) {
        const now = Date.now()
        yield* writeState({
          ...(yield* readState),
          failures,
          retryAt: failures === 0 ? null : now + retryDelay(failures, Math.random()),
          lastError: { at: now, message },
          ...(failures === 0 ? {} : { connection: "unreachable" as const })
        })
      })

      const refuse = Effect.fnUntraced(function*(connection: string, message: string) {
        const state = yield* readState
        yield* writeState({
          ...state,
          rejected: [...new Set([...state.rejected, connection])],
          ...(connection === state.current ? { connection: "rejected" as const, identity: null } : {}),
          lastError: { at: Date.now(), message }
        })
        return connection !== state.current
      })

      const sync = (force: boolean) =>
        syncing.withPermits(1)(Effect.gen(function*() {
          if ((yield* Effect.promise(readSettings)).offline) return
          yield* queue.trim(QUEUE_LIMIT_BYTES)
          const before = (yield* readState).lastUpload?.at
          for (let sent = 0; sent < BATCHES_PER_SYNC; sent++) {
            const state = yield* readState
            if (!force && state.retryAt !== null && state.retryAt > Date.now()) break
            const batch = yield* queue.next({ ...BATCH_LIMITS, records: state.batchRecords ?? BATCH_LIMITS.records })
            if (batch === undefined) break
            if (!(yield* upload(batch, state))) break
          }

          // An upload can identify and verify the user's accounts: their standing is read again after one.
          const state = yield* readState
          const connection = state.current === null ? undefined : state.connections[state.current]
          if (state.lastUpload?.at !== before && connection !== undefined) yield* check(state.current!, connection)
        })).pipe(Effect.withSpan("Uploader.sync"))

      const status = Effect.gen(function*() {
        const state = yield* readState
        const totals = yield* queue.totals
        return {
          connection: state.connection,
          identity: state.identity,
          queued: { records: totals.records, bytes: totals.bytes },
          lastUpload: state.lastUpload,
          lastError: state.lastError,
          retryAt: state.retryAt,
          droppedOldest: totals.droppedOldest
        } satisfies UploadStatus
      })

      const pair = Effect.fn("Uploader.pair")(function*(serverUrl: string, code: PairingCode) {
        const client = yield* tide.anonymous(serverUrl)
        const redeemed = yield* client.pairing.pair({ payload: { code } }).pipe(
          Effect.map((device) => device.token),
          Effect.catchTags({
            NotFound: () => Effect.succeed<PairOutcome>({ outcome: "unknownCode" }),
            Conflict: () => Effect.succeed<PairOutcome>({ outcome: "deviceLimit" })
          }),
          // tide answers 429, outside the contract, once an address has tried too many codes.
          Effect.catch((error) =>
            Effect.succeed<PairOutcome>({
              outcome: error._tag === "HttpClientError" && error.response?.status === 429
                ? "tooManyTries"
                : "unreachable"
            })
          )
        )
        if (typeof redeemed !== "string") return redeemed

        yield* configure(yield* Effect.promise(() => writeSettings({ serverUrl, token: redeemed })))
        yield* sync(true)
        return { outcome: "paired", identity: (yield* readState).identity } satisfies PairOutcome
      })

      const current = Effect.map(readState, (state) => {
        const connection = state.current === null ? undefined : state.connections[state.current]
        if (
          state.current === null || connection === undefined || state.identity === null ||
          state.connection === "rejected"
        ) return null
        return { id: state.current, connection, identity: state.identity }
      })

      return Uploader.of({ enqueue, sync, configure, pair, status, current })
    })
  )
}
