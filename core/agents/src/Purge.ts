/**
 * Removes a purged app's agents, agent runs and memories, with their encrypted state.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { vault } from "@envoyos/identity/Schema"
import { and, eq, inArray, sql } from "drizzle-orm"
import { Effect } from "effect"

import { memories } from "./library/Schema.ts"
import { controls, definitions, pendingEvents, runs } from "./Schema.ts"

/**
 * Deletes the app's agent definitions, their queued events and runs, and its memories. Run state and memory bodies
 * are vault rows, so they go in the same transaction. Memories match the installation id or the manifest id, because
 * the owner names a memory's app either way. The app also leaves every owner's paused list.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id, slug }) {
  const agents = tx.select({ id: definitions.id }).from(definitions).where(eq(definitions.app, id))
  yield* tx.delete(pendingEvents).where(inArray(pendingEvents.agent, agents))

  const states = yield* tx.delete(runs).where(eq(runs.app, id)).returning({ state: runs.state })
  const references = states.flatMap(({ state }) => state === null ? [] : [state])
  if (references.length) yield* tx.delete(vault).where(inArray(vault.id, references))

  yield* tx.delete(definitions).where(eq(definitions.app, id))
  yield* tx.update(controls).set({ pausedApps: sql`array_remove(${controls.pausedApps}, ${id})` })
    .where(sql`${id} = ANY(${controls.pausedApps})`)

  const forgotten = yield* tx.delete(memories).where(inArray(memories.app, [id, slug]))
    .returning({ reference: memories.reference })
  if (forgotten.length) {
    yield* tx.delete(vault).where(
      and(eq(vault.service, "memory"), inArray(vault.id, forgotten.map(({ reference }) => reference)))
    )
  }
})
