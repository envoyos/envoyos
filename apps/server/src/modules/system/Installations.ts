/**
 * Owner-only, revision-checked administration of separately deployed applications.
 * @stability unstable
 * @since 0.0.1
 */
import { installations as group } from "@envoyos/api/Installations"
import { CurrentActor } from "@envoyos/api/Security"
import { active, change, Conflict, decide, inventory, record, visible } from "@envoyos/applications/Registry"
import { history, installations } from "@envoyos/applications/Schema"
import { invite } from "@envoyos/identity/access/Invitations"
import { audit } from "@envoyos/identity/Contract"
import { Forbidden, FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { desc, eq } from "drizzle-orm"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { transact } from "../../platform/http/Call.ts"
import * as Failure from "../../platform/http/Failure.ts"
import { download, queue, readAgent, reviewConfiguration } from "./Agent.ts"
import { authorizeDomain, domainLink } from "./DomainAccess.ts"
import { downloadKit } from "./KitDownload.ts"

const failure = Failure.declare(Failure.registry)

const requireFresh = Effect.gen(function*() {
  if (!(yield* CurrentActor).fresh) return yield* new FreshSignInRequired()
})

/** @internal */
export const installationRoutes = (apps: ReadonlyArray<string>) => ({
  group,
  layer: HttpApiBuilder.group(HttpApi.make("workspace").add(group), "installations", (handlers) => handlers.handleAll({
    kitDownload: ({ params }) =>
      Effect.flatMap(CurrentActor, (actor) => downloadKit({ actor }, params.id)).pipe(failure),
    download: ({ params }) => Effect.flatMap(CurrentActor, (actor) => download({ actor }, params.id)).pipe(failure),
    agent: () => readAgent.pipe(failure),
    domainLink: ({ payload }) => transact(apps, (call) => domainLink(call, payload.operation)).pipe(failure),
    planConfiguration: ({ payload }) => reviewConfiguration(payload).pipe(failure),
    submit: ({ payload }) =>
      transact(apps, (call) => Effect.gen(function*() {
        if (payload.action === "archive" || payload.action === "kit" || payload.action === "confirmKit") {
          yield* requireFresh

          const ticket = yield* queue(call, payload)
          yield* audit(call, "recovery." + (payload.action === "archive" ? payload.step : payload.action), ticket.id)

          return ticket
        }

        if (payload.action === "domain") {
          yield* requireFresh
          yield* authorizeDomain(call, payload)
        }

        if (payload.action === "configuration") {
          yield* requireFresh
          yield* audit(call, "configuration." + payload.edit.action, payload.operation)
        }

        return yield* queue(call, payload)
      })).pipe(failure),
    list: () => transact(apps, inventory).pipe(failure),
    invite: ({ params, payload }) =>
      transact(apps, (call) => Effect.gen(function*() {
        const row = yield* active(call, params.id).pipe(Effect.catchTag("Unauthorized", () => new Missing()))
        const { revision, ...request } = payload
        if (row.revision !== revision) return yield* new Conflict()

        const invitation = yield* invite(
          { ...call, installed: [row] },
          { ...request, app: row.slug, redeemHours: 24 }
        ).pipe(Effect.catchTag("Unauthorized", () => new Conflict()))
        yield* record(call, row, "invite", row.revision, "Guest invitation created")

        return invitation
      })).pipe(failure),
    change: ({ params, payload }) =>
      transact(apps, (call) => Effect.gen(function*() {
        if (!["disable", "reset", "rename"].includes(payload.action)) yield* requireFresh

        // The owner is fresh enough here, so a refusal means a locked name.
        const row = yield* change(call, params.id, payload).pipe(Effect.catchTag("Unauthorized", () => new Forbidden()))

        return visible(row)
      })).pipe(failure),
    audit: ({ params }) =>
      transact(apps, (call) => Effect.gen(function*() {
        const events = yield* call.tx.select({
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
        }).from(history).where(eq(history.installation, params.id)).orderBy(desc(history.at), desc(history.id)).limit(
          1000
        )

        return { events, retentionDays: null }
      })).pipe(failure),
    simulate: ({ params, payload }) =>
      transact(apps, (call) => Effect.gen(function*() {
        const [row] = yield* call.tx.select().from(installations).where(eq(installations.id, params.id))
        if (!row) return yield* new Missing()

        return yield* decide(call, row, payload, true)
      })).pipe(failure)
  }))
})
