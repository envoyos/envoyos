/**
 * Every package that keeps an app's rows without a cascade from its installation, and the purge that runs them all.
 * Adding such a table means one purge function in its owning package and its table here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Agents from "@envoyos/agents/Purge"
import * as Ai from "@envoyos/ai/Purge"
import type { Transaction } from "@envoyos/database/Database"
import type { Purge } from "@envoyos/database/Retention"
import * as Events from "@envoyos/events/Purge"
import * as Identity from "@envoyos/identity/Purge"
import * as Integrations from "@envoyos/integrations/Purge"
import * as Notifications from "@envoyos/notifications/Purge"
import * as Search from "@envoyos/search/Purge"
import * as Settings from "@envoyos/settings/Purge"
import * as Sharing from "@envoyos/sharing/Purge"
import { retireStorage } from "@envoyos/storage/Objects"
import { Effect } from "effect"

/**
 * One package's purge and the tables it empties of the app, as `schema.table`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PurgeTarget {
  readonly tables: ReadonlyArray<string>
  readonly purge: Purge
}

/**
 * The registry an app purge runs, in order.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const purges: ReadonlyArray<PurgeTarget> = [
  // Retires files rather than deleting them: the files window reclaims their bytes after backup checks.
  {
    tables: [
      "storage.objects",
      "storage.blobs",
      "storage.uploads",
      "storage.native_objects",
      "storage.processing_jobs",
      "storage.collections",
      "storage.quotas"
    ],
    purge: (tx, { id }, now) => retireStorage(tx, { app: id }, now)
  },
  {
    tables: ["agents.pending_events", "agents.runs", "agents.definitions", "agents.controls", "library.memories"],
    purge: Agents.purgeApp
  },
  { tables: ["knowledge.indexes", "knowledge.evaluations"], purge: Ai.purgeApp },
  {
    tables: [
      "integrations.syncs",
      "integrations.grants",
      "integrations.executions",
      "integrations.bindings",
      "webhooks.endpoints"
    ],
    purge: Integrations.purgeApp
  },
  {
    tables: ["notifications.occurrences", "notifications.inbox", "notifications.preferences"],
    purge: Notifications.purgeApp
  },
  { tables: ["core.credentials", "core.app_sessions", "core.blocked_capabilities"], purge: Identity.purgeApp },
  { tables: ["core.shares"], purge: Sharing.purgeApp },
  { tables: ["search.generations"], purge: Search.purgeApp },
  { tables: ["core.setting_overrides"], purge: Settings.purgeApp },
  // Last, because the purges above publish events whose revision counters it removes.
  { tables: ["events.revisions", "events.enabled_apps"], purge: Events.purgeApp }
]

/**
 * Runs every registered purge in the transaction that deletes the installation. The delete itself cascades to the
 * tables with a foreign key to the installation.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApplication = Effect.fnUntraced(
  function*(tx: Transaction, app: { readonly id: string; readonly slug: string }, now: number) {
    for (const { purge } of purges) yield* purge(tx, app, now)
  }
)
