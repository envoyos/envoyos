/**
 * Owner-only, revision-checked administration of separately deployed applications.
 * @stability unstable
 * @since 0.0.1
 */
import { installations as group } from "@envoyos/api/Installations"
import { active, change, Conflict, decide, inventory, record, visible } from "@envoyos/applications/Registry"
import { history, installations } from "@envoyos/applications/Schema"
import { invite } from "@envoyos/identity/access/Invitations"
import { audit, denied, Unauthorized } from "@envoyos/identity/Contract"
import { desc, eq } from "drizzle-orm"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { session } from "../identity/BrowserSession.ts"
import { download, queue, readAgent, reviewConfiguration } from "./Agent.ts"
import { authorizeDomain, domainLink } from "./DomainAccess.ts"
import { downloadKit } from "./KitDownload.ts"

const failure = (error: unknown) =>
  Effect.succeed(
    error instanceof Unauthorized ?
      HttpServerResponse.jsonUnsafe({ _tag: "Unauthorized" }, { status: 401 }) :
      error instanceof Conflict ?
      HttpServerResponse.jsonUnsafe({ _tag: "Conflict" }, { status: 409 }) :
      HttpServerResponse.jsonUnsafe({ _tag: "Unavailable" }, { status: 503 })
  )

/** @internal */
export const installationRoutes = (apps: ReadonlyArray<string>) => ({
  group,
  layer: HttpApiBuilder.group(HttpApi.make("workspace").add(group), "installations", (handlers) => handlers.handleAll({
    kitDownload: ({ params }) =>
      session(apps, "system", (call) => downloadKit(call, params.id)).pipe(Effect.catch(failure)),
    download: ({ params }) => session(apps, "system", (call) => download(call, params.id)).pipe(Effect.catch(failure)),
    agent: () => session(apps, "system", () => readAgent).pipe(Effect.catch(failure)),
    domainLink: ({ payload }) =>
      session(apps, "system", (call) => Effect.gen(function*() {
        if (!call.actor?.fresh) return HttpServerResponse.jsonUnsafe({ _tag: "FreshSignInRequired" }, { status: 403 })
        return yield* domainLink(call, payload.operation)
      })).pipe(Effect.catch(failure)),
    planConfiguration: ({ payload }) =>
      session(apps, "system", (call) => Effect.gen(function*() {
        if (!call.actor?.fresh) return HttpServerResponse.jsonUnsafe({ _tag: "FreshSignInRequired" }, { status: 403 })
        return yield* reviewConfiguration(payload)
      })).pipe(Effect.catch(failure)),
    submit: ({ payload }) =>
      session(apps, "system", (call) => Effect.gen(function*() {
        if (payload.action === "archive" || payload.action === "kit" || payload.action === "confirmKit") {
          if (!call.actor?.fresh) return HttpServerResponse.jsonUnsafe({ _tag: "FreshSignInRequired" }, { status: 403 })
          const ticket = yield* queue(call, payload)
          yield* audit(call, "recovery." + (payload.action === "archive" ? payload.step : payload.action), ticket.id)
          return ticket
        }
        if (payload.action === "domain") {
          if (!call.actor?.fresh) return HttpServerResponse.jsonUnsafe({ _tag: "FreshSignInRequired" }, { status: 403 })
          yield* authorizeDomain(call, payload)
        }
        if (payload.action === "configuration") {
          if (!call.actor?.fresh) return HttpServerResponse.jsonUnsafe({ _tag: "FreshSignInRequired" }, { status: 403 })
          yield* audit(call, "configuration." + payload.edit.action, payload.operation)
        }
        return yield* queue(call, payload)
      })).pipe(Effect.catch(failure)),
    list: () => session(apps, "system", inventory).pipe(Effect.catch(failure)),
    invite: ({ params, payload }) =>
      session(apps, "system", (call) => Effect.gen(function*() {
        const row = yield* active(call, params.id)
        if (!call.actor?.fresh) return yield* denied
        const { revision, ...request } = payload
        if (row.revision !== revision) return yield* new Conflict()
        const invitation = yield* invite(
          { ...call, installed: [row] },
          { ...request, app: row.slug, redeemHours: 24 }
        ).pipe(Effect.catchTag("Unauthorized", () => new Conflict()))
        yield* record(call, row, "invite", row.revision, "Guest invitation created")
        return invitation
      })).pipe(Effect.catch(failure)),
    change: ({ params, payload }) =>
      session(apps, "system", (call) => change(call, params.id, payload).pipe(Effect.map(visible))).pipe(
        Effect.catch(failure)
      ),
    audit: ({ params }) =>
      session(apps, "system", (call) => Effect.gen(function*() {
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
      })).pipe(Effect.catch(failure)),
    simulate: ({ params, payload }) =>
      session(apps, "system", (call) => Effect.gen(function*() {
        const [row] = yield* call.tx.select().from(installations).where(eq(installations.id, params.id))
        if (!row) return yield* denied
        return yield* decide(call, row, payload, true)
      })).pipe(Effect.catch(failure))
  }))
})
