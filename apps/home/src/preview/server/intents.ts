/**
 * The intents group, served from the world. Only the owner reads or sends an intent. The source app's name comes from
 * the cast, and the handlers are the other apps whose declared handlers accept the item, by the rule Core uses.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Conflict, Forbidden, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { type InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { acceptedParts, openUrl } from "@envoyos/sdk/Intents"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { captureText, sendIntent } from "../actions/intents.ts"
import { HomeApi } from "../api.ts"
import type { PreviewIntent } from "../world/intents.ts"
import type { World } from "../world/World.ts"
import { currentSession } from "./security.ts"

const world = Store.read<World>()

const owner = Effect.gen(function*() {
  const session = yield* currentSession
  if (session === "signedOut") return yield* new Unauthorized()
  if (session === "guest") return yield* new Forbidden()
})

const found = Effect.fnUntraced(function*(id: string) {
  yield* owner
  const { intents } = yield* world
  const intent = intents.items.find((candidate) => candidate.id === id)
  if (!intent) return yield* new Missing()

  return intent
})

const handlersOf = ({ desktop }: World, intent: PreviewIntent) =>
  desktop.apps.filter((app) => app.id !== intent.source && app.state === "open").flatMap((app) =>
    (app.handles ?? []).flatMap((handler) =>
      handler.action === intent.action && acceptedParts(handler, intent.subject).length > 0
        ? [{
          installation: app.installation as InstallationId,
          app: app.id,
          name: app.name,
          handler: handler.id,
          title: handler.title
        }]
        : []
    )
  )

const intents = HttpApiBuilder.group(HomeApi, "intents", (handlers) =>
  handlers.handleAll({
    read: Effect.fnUntraced(function*({ params }) {
      const intent = yield* found(params.id)
      const current = yield* world
      // Text the owner captured in Home has no source app.
      const source = intent.source === "home"
        ? { id: "home", name: "Home" }
        : current.desktop.apps.find((app) => app.id === intent.source)
      if (!source) return yield* new Missing()

      const state = intent.sent ? "dispatched" : intent.expiresAt <= current.now ? "expired" : "open"

      return {
        id: intent.id,
        action: intent.action,
        state,
        expiresAt: intent.expiresAt,
        source: { app: source.id, name: source.name },
        subject: intent.subject,
        handlers: state === "open" ? handlersOf(current, intent) : []
      } as const
    }),
    dispatch: Effect.fnUntraced(function*({ params, payload }) {
      const intent = yield* found(params.id)
      const target = (yield* world).desktop.apps.find((app) => app.installation === payload.installation)
      const handler = target?.handles?.find((item) => item.id === payload.handler && item.action === intent.action)
      if (!target || !handler || target.id === intent.source) return yield* new Missing()
      if (acceptedParts(handler, intent.subject).length === 0) return yield* new Forbidden()

      yield* Store.act(sendIntent, intent.id, target.id, handler.id)

      return handler.path && intent.subject.reference
        ? { _tag: "Opened" as const, url: openUrl("https://" + target.host, handler.path, intent.subject.reference) }
        : { _tag: "Sent" as const, run: RunId.make("00000000-0000-4000-8000-000000000501"), app: target.name }
    }),
    handlers: Effect.fnUntraced(function*() {
      yield* owner
      return (yield* world).desktop.apps.filter((app) => app.state === "open").flatMap((app) =>
        (app.handles ?? []).map((handler) => ({
          installation: app.installation as InstallationId,
          app: app.id,
          manifest: app.id,
          name: app.name,
          origin: "https://" + app.host,
          handler
        }))
      )
    }),
    capture: Effect.fnUntraced(function*({ payload }) {
      yield* owner
      const current = yield* world
      const target = current.desktop.apps.find((app) => app.installation === payload.installation)
      if (!target) return yield* new Missing()

      // A retry with the same key answers with the run it started, as Core does.
      const sent = current.intents.items.find((item) => item.id === payload.key)
      if (sent && sent.sent?.app !== target.id) return yield* new Conflict()
      if (!sent) yield* Store.act(captureText, payload.key, target.id, payload.handler, payload.text)
      return { _tag: "Sent" as const, run: RunId.make("00000000-0000-4000-8000-000000000502"), app: target.name }
    })
  }))

/**
 * The intents group.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const intentRoutes = [intents] as const
