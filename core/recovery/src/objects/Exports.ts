/**
 * Explicit projections for the owner-readable portion of a sealed inventory.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { instructions } from "@envoyos/agents/library/Schema"
import { installations } from "@envoyos/applications/Schema"
import type { Transaction } from "@envoyos/database/Database"
import { preferences } from "@envoyos/notifications/Schema"
import { instruction } from "@envoyos/protocol/Library"
import { rule } from "@envoyos/protocol/Notifications"
import { eq, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

const application = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  slug: Schema.NonEmptyString,
  origin: Schema.NonEmptyString,
  publisher: Schema.NonEmptyString,
  digest: Schema.NonEmptyString,
  image: Schema.NonEmptyString,
  version: Schema.NonEmptyString
})

const owner = Schema.String.check(Schema.isUUID())

/**
 * Include only portable owner data. New sections must have an explicit schema and projection.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const records = Schema.Struct({
  applications: Schema.Array(application),
  notificationRules: Schema.Array(Schema.Struct({
    owner,
    app: Schema.String,
    category: Schema.String,
    rule
  })),
  instructions: Schema.Array(Schema.Struct({
    owner,
    environment: Schema.String,
    definition: instruction
  }))
})

const exporters = {
  applications: (tx) =>
    tx.select({
      id: installations.id,
      slug: installations.slug,
      origin: installations.origin,
      publisher: installations.publisher,
      digest: installations.digest,
      image: sql<string>`${installations.release}->>'image'`,
      version: sql<string>`${installations.release}->>'version'`
    }).from(installations).orderBy(installations.id),
  notificationRules: (tx) =>
    tx.select({
      owner: preferences.owner,
      app: preferences.app,
      category: preferences.category,
      rule: preferences.rule
    }).from(preferences).orderBy(preferences.owner, preferences.app, preferences.category),
  instructions: (tx) =>
    tx.select({
      owner: instructions.owner,
      environment: instructions.environment,
      definition: instructions.definition
    }).from(instructions).where(eq(instructions.current, true)).orderBy(instructions.owner, instructions.id)
} satisfies {
  [Key in keyof typeof records.Type]: (tx: Transaction) => Effect.Effect<typeof records.Type[Key], unknown>
}

/**
 * Freeze the application release locks, preferences and instruction definitions until the database timestamp is recorded.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const exportRecords = Effect.fnUntraced(function*(tx: Transaction) {
  yield* tx.execute(sql`lock table ${preferences}, ${instructions}, ${installations} in share mode`)

  return {
    applications: yield* exporters.applications(tx),
    notificationRules: yield* exporters.notificationRules(tx),
    instructions: yield* exporters.instructions(tx)
  }
})
