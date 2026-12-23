/**
 * Removes a purged app's integration bindings and webhook endpoints, with their encrypted inputs and credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { vault } from "@envoyos/identity/Schema"
import { eq, inArray } from "drizzle-orm"
import { Effect } from "effect"

import { bindings, executions, grants, syncs } from "./Schema.ts"
import { endpoints } from "./webhooks/Schema.ts"

/**
 * Deletes the app's bindings with their grants, syncs and execution history, then its webhook endpoints. Sync pages
 * and endpoint secrets are vault rows, so they go in the same transaction. Call windows and MCP grants cascade from
 * the binding, and workflow and MCP records that named a binding keep their history without it.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id }) {
  const owned = tx.select({ id: bindings.id }).from(bindings).where(eq(bindings.app, id))

  const pages = yield* tx.delete(syncs).where(inArray(syncs.binding, owned))
    .returning({ input: syncs.input, cursor: syncs.cursor, result: syncs.result })
  yield* tx.delete(grants).where(inArray(grants.binding, owned))
  yield* tx.delete(executions).where(inArray(executions.binding, owned))
  yield* tx.delete(bindings).where(eq(bindings.app, id))

  const secrets = yield* tx.delete(endpoints).where(eq(endpoints.app, id)).returning({
    credential: endpoints.credential
  })

  const references = [
    ...pages.flatMap((page) => [page.input, page.cursor, page.result]),
    ...secrets.map(({ credential }) => credential)
  ].filter((reference) => reference !== null)
  if (references.length) yield* tx.delete(vault).where(inArray(vault.id, references))
})
