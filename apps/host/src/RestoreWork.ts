/**
 * Read restored domain references with the app login. Never run an app view as postgres.
 * @stability unstable
 * @since 0.0.1
 */
import { PendingIntent, RestorePlan, RestoreWork } from "@envoyos/protocol/AppRestore"
import { Effect, Schema } from "effect"

import { databaseName } from "./AppDatabase.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { psql } from "./Docker.ts"
import { CapacityExceeded, HostStateInvalid } from "./HostError.ts"

const query = (postgres: string, id: string, statement: string) => {
  const database = databaseName(id)
  return psql(postgres, database, "SET statement_timeout='15s'; SET search_path=pg_catalog;\n" + statement + "\n", {
    user: database
  })
}

const inventory = Effect.fnUntraced(function*(postgres: string, id: string) {
  const read = (sql: string) =>
    query(
      postgres,
      id,
      "BEGIN READ ONLY; SELECT CASE WHEN octet_length(items::text)<=140000 THEN items ELSE NULL END FROM (SELECT coalesce(jsonb_agg(item),'[]') items FROM (" +
        sql + " LIMIT 513) rows) bounded; COMMIT;"
    )
  const sources = yield* query(
    postgres,
    id,
    "SELECT to_regclass('public.envoyos_restore') IS NOT NULL, to_regclass('public.job_outbox') IS NOT NULL;"
  )
  const [view, outbox] = sources.split("|")
  const work = view === "t" ? yield* read("SELECT work AS item FROM public.envoyos_restore") : "[]"
  const intents = outbox === "t" ?
    yield* read(
      "SELECT jsonb_build_object('id',id,'installation',installation,'revision',revision,'owner',owner_id,'request',request) item FROM public.job_outbox WHERE run_id IS NULL AND due IS NOT NULL"
    ) :
    "[]"
  if (!work || !intents || Buffer.byteLength(work + intents) > 145000) {
    return yield* new CapacityExceeded({ message: "Reduce the recovery inventory before restoring." })
  }
  const unreadable = () =>
    new HostStateInvalid({ message: "The application reported invalid restore work. Check its envoyos_restore view." })

  return {
    work: yield* Schema.decodeUnknownEffect(
      Schema.fromJsonString(Schema.Array(RestoreWork).check(Schema.isMaxLength(512)))
    )(work).pipe(Effect.mapError(unreadable)),
    intents: yield* Schema.decodeUnknownEffect(
      Schema.fromJsonString(Schema.Array(PendingIntent).check(Schema.isMaxLength(512)))
    )(intents).pipe(Effect.mapError(unreadable))
  }
})

/**
 * Send the app's pending work for review before a restore.
 * @internal
 */
export const reviewWork = Effect.fnUntraced(
  function*(host: OperatorHost, postgres: string, id: string, target: object) {
    const records = yield* inventory(postgres, id)
    const reviewed = yield* host.request({ ...target, action: "reviewRestore", ...records })
    const plan = yield* Schema.decodeUnknownEffect(RestorePlan)(reviewed).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Console returned an invalid restore plan." }))
    )
    return { plan, ids: records.intents.map((row) => row.id) }
  }
)

// Keep authorised intents out of the delivery loop until Core commits this generation.
const heldUntil = 253402300799999

/**
 * Make the held outbox jobs of a restored app due again.
 * @internal
 */
export const releaseWork = Effect.fnUntraced(function*(postgres: string, id: string, pending: ReadonlyArray<string>) {
  if (!pending.length) return
  yield* query(
    postgres,
    id,
    "UPDATE public.job_outbox SET due=0 WHERE due=" + heldUntil + " AND run_id IS NULL AND id IN ('" +
      pending.join("','") + "');"
  )
})

/**
 * Settle restored work rows while the application is stopped, applying only validated UUIDs to matching rows.
 * @internal
 */
export const settleWork = Effect.fnUntraced(
  function*(postgres: string, id: string, review: { plan: typeof RestorePlan.Type; ids: ReadonlyArray<string> }) {
    const { plan, ids } = review
    if (!ids.length) return
    const statements = ["BEGIN;"]
    for (const key of ids) {
      const run = plan.acknowledged.find((entry) => entry.id === key)?.run
      const update = run
        ? "run_id='" + run +
          "',acknowledged=(extract(epoch from now())*1000)::bigint, request=NULL,due=NULL,reason=NULL"
        : plan.pending.includes(key)
        ? "due=" + heldUntil + ",reason=NULL"
        : "due=NULL,reason='Denied'"
      statements.push(
        "UPDATE public.job_outbox SET lease=NULL," + update + " WHERE id='" + key + "' AND run_id IS NULL;"
      )
    }
    statements.push("COMMIT;")
    yield* query(postgres, id, statements.join("\n"))
  }
)
