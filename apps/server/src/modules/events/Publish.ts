/**
 * Admit a reference once under its signed manifest. Never accept a caller-supplied source.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation } from "@envoyos/applications/Registry"
import { appLinks, installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { submissionTrace } from "@envoyos/database/TraceContext"
import { publications } from "@envoyos/events/Schema"
import type { Principal } from "@envoyos/integrations/Authority"
import { Publication } from "@envoyos/sdk/Events"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { and, eq, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

/**
 * Publishes an event an installed app declared in its manifest, once per reference. `chain` is the call chain the
 * event carries from the run that published it; a publication that would carry more than three apps is denied.
 * @internal
 */
export const publishInstalled = Effect.fn("Installed.publish")(
  function*(
    principal: Principal,
    client: Installation,
    resource: string,
    payload: Schema.Json,
    transaction?: Transaction,
    chain: ReadonlyArray<InstallationId> = []
  ) {
    const input = yield* Schema.decodeUnknownEffect(Publication, { onExcessProperty: "error" })(payload)
    const contract = client.release.manifest.events?.find((e) => e.name === resource && e.version === input.version)

    if (
      !contract || input.name !== resource ||
      Object.keys(input.fields).some((field) => !contract.fields.includes(field))
    ) return yield* new ServiceError({ reason: "Denied" })
    // A subscriber's call would extend the chain past its depth limit, so the event could never be acted on.
    if (chain.length > 3) return yield* new ServiceError({ reason: "Denied" })

    const db = yield* Database
    const app = client.id
    const digest = sha256Base64Url(
      JSON.stringify([resource, input.version, input.id, input.revision, Object.entries(input.fields).sort()])
    )

    const write = Effect.fnUntraced(function*(tx: Transaction) {
      const [current] = yield* tx.select().from(installations).where(eq(installations.id, app)).for("share")
      if (
        current?.status !== "active" || !current.healthy || !current.credential ||
        current.revision !== client.revision || !current.grants.includes("events.publish")
      ) return yield* new ServiceError({ reason: "Denied" })

      yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${app + input.key},0))`)
      const [prior] = yield* tx.select().from(publications).where(
        and(eq(publications.app, app), eq(publications.key, input.key))
      )
      if (prior) {
        if (prior.digest !== digest) return yield* new ServiceError({ reason: "Conflict" })
        return prior.event
      }

      // The `apps` consumer checks each link again when it delivers. This only skips events nobody subscribed to.
      const [subscribed] = yield* tx.select({ id: appLinks.id }).from(appLinks).where(and(
        eq(appLinks.provider, client.slug),
        eq(appLinks.kind, "events"),
        eq(appLinks.name, input.name),
        eq(appLinks.version, input.version),
        eq(appLinks.state, "granted")
      )).limit(1)
      const subscribers = subscribed ? ["apps"] : []

      const origin = yield* submissionTrace
      yield* tx.execute(sql`select set_config('workspace.originating_span',${origin ?? ""},true)`)
      const { rows: [{ id }] } = yield* tx.execute<{ id: string }>(
        sql`select events.publish(${app},${
          client.slug + "." + input.name
        },${contract.resource},${input.id},${input.revision}::bigint,${principal.trace},null,null,${input.version},${
          JSON.stringify(subscribers)
        }::jsonb) as id`
      )
      yield* tx.insert(publications).values({
        app,
        key: input.key,
        digest,
        event: id,
        fields: input.fields,
        owner: principal.owner,
        chain: [...chain]
      })

      // Send an installation-only hint to Home. Never send the app's record ID or fields.
      if (current.release.manifest.desktop?.widgets?.some((widget) => widget.kind === "live" && widget.provider)) {
        yield* tx.execute(sql`select events.publish('system','widget.updated','widget',${app},null,
          ${principal.trace},null,null,1,'["live"]'::jsonb)`)
      }

      return id
    })
    return yield* (transaction ? write(transaction) : db.transaction(write))
  }
)
