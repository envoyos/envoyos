/**
 * Owner-only, revision-checked administration of separately deployed applications.
 * @stability unstable
 * @since 0.0.1
 */
import { installations as group } from "@envoyos/api/Installations"
import { SessionActor } from "@envoyos/api/Security"
import { decide } from "@envoyos/applications/Access"
import { confirm, forCaller, forProvider, revoke, setMode } from "@envoyos/applications/Links"
import { active, change, Conflict, inventory, record, visible } from "@envoyos/applications/Registry"
import { history, installations } from "@envoyos/applications/Schema"
import { CurrentTransaction } from "@envoyos/database/Database"
import { invite } from "@envoyos/identity/access/Invitations"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { desc, eq } from "drizzle-orm"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { transact } from "../../platform/http/Request.ts"
import { deliveries } from "../events/Subscriptions.ts"
import { download, queue, readHostStatus, reviewConfiguration } from "./Agent.ts"
import { authorizeDomain, domainLink } from "./DomainAccess.ts"
import * as SystemFailure from "./Failure.ts"
import { downloadKit } from "./KitDownload.ts"

const failure = Failure.declare(SystemFailure.registry)

const requireFresh = Effect.gen(function*() {
  if (!(yield* SessionActor).fresh) return yield* new FreshSignInRequired()
})

/**
 * The installation administration routes and their handlers.
 * @internal
 */
export const installationRoutes = (apps: ReadonlyArray<string>) => ({
  group,
  layer: HttpApiBuilder.group(HttpApi.make("workspace").add(group), "installations", (handlers) => handlers.handleAll({
    kitDownload: ({ params }) =>
      Effect.flatMap(
        SessionActor,
        ({ csrf: _csrf, ...actor }) => downloadKit(params.id).pipe(Effect.provideService(CurrentActor, actor))
      ).pipe(failure),
    download: ({ params }) =>
      Effect.flatMap(
        SessionActor,
        ({ csrf: _csrf, ...actor }) => download(params.id).pipe(Effect.provideService(CurrentActor, actor))
      ).pipe(failure),
    agent: () => readHostStatus.pipe(failure),
    domainLink: ({ payload }) => transact(apps, domainLink(payload.operation)).pipe(failure),
    planConfiguration: ({ payload }) => reviewConfiguration(payload).pipe(failure),
    submit: ({ payload }) =>
      transact(
        apps,
        Effect.gen(function*() {
          if (payload.action === "archive" || payload.action === "kit" || payload.action === "confirmKit") {
            yield* requireFresh

            const ticket = yield* queue(payload)
            yield* audit("recovery." + (payload.action === "archive" ? payload.step : payload.action), ticket.id)

            return ticket
          }

          if (payload.action === "domain") {
            yield* requireFresh
            yield* authorizeDomain(payload)
          }

          if (payload.action === "configuration") {
            yield* requireFresh
            yield* audit("configuration." + payload.edit.action, payload.operation)
          }

          return yield* queue(payload)
        })
      ).pipe(failure),
    list: () => transact(apps, inventory()).pipe(failure),
    invite: ({ params, payload }) =>
      transact(
        apps,
        Effect.gen(function*() {
          const row = yield* active(params.id)
          const { revision, ...request } = payload
          if (row.revision !== revision) return yield* new Conflict()

          const invitation = yield* invite({ ...request, app: row.slug, redeemHours: 24 }).pipe(
            Effect.updateService(RequestContext, (request) => ({ ...request, installed: [row] }))
          ).pipe(Effect.catchTag("Unauthorized", () => new Conflict()))
          yield* record(row, "invite", row.revision, "Guest invitation created")

          return invitation
        })
      ).pipe(failure),
    change: ({ params, payload }) =>
      transact(
        apps,
        Effect.gen(function*() {
          if (!["disable", "reset", "rename"].includes(payload.action)) yield* requireFresh

          const row = yield* change(params.id, payload)

          return visible(row)
        })
      ).pipe(failure),
    audit: ({ params }) =>
      transact(
        apps,
        Effect.gen(function*() {
          const tx = yield* CurrentTransaction
          const events = yield* tx.select({
            at: history.at,
            actor: history.actor,
            action: history.action,
            target: history.target,
            reason: history.reason,
            outcome: history.outcome,
            requestId: history.requestId,
            digest: history.digest,
            grants: history.grants,
            previousRevision: history.previousRevision,
            revision: history.revision
          }).from(history).where(eq(history.installation, params.id)).orderBy(desc(history.at), desc(history.id))
            .limit(
              1000
            )

          return { events, retentionDays: null }
        })
      ).pipe(failure),
    appLinks: ({ params }) =>
      transact(
        apps,
        Effect.gen(function*() {
          const tx = yield* CurrentTransaction
          const [row] = yield* tx.select({ slug: installations.slug }).from(installations).where(
            eq(installations.id, params.id)
          )
          if (!row) return yield* new Missing()

          const delivered = yield* deliveries(tx, params.id)
          const uses = (yield* forCaller(params.id)).map((link) =>
            link.kind === "events"
              ? { ...link, deliveries: delivered.get(link.id) ?? { delivered: 0, failed: [] } }
              : link
          )

          return { uses, provides: yield* forProvider(row.slug) }
        })
      ).pipe(failure),
    changeAppLink: ({ params, payload }) =>
      transact(
        apps,
        payload.action === "mode"
          ? setMode(params.id, params.link, payload.mode, payload.revision)
          : payload.action === "confirm"
          ? confirm(params.id, params.link, payload.revision)
          : revoke(params.id, params.link, payload.revision)
      ).pipe(failure),
    simulate: ({ params, payload }) =>
      transact(
        apps,
        Effect.gen(function*() {
          const tx = yield* CurrentTransaction
          const [row] = yield* tx.select().from(installations).where(eq(installations.id, params.id))
          if (!row) return yield* new Missing()

          return yield* decide(row, payload, true)
        })
      ).pipe(failure)
  }))
})
