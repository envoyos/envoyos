/**
 * Trusted notification controls for the system owner and authorized device origins.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { notifications as group, pushGroup } from "@envoyos/api/Notifications"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { RequestContext } from "@envoyos/identity/Contract"
import * as Channels from "@envoyos/notifications/Channels"
import * as Inbox from "@envoyos/notifications/Inbox"
import { NotificationsConfig } from "@envoyos/notifications/NotificationsConfig"
import { rulesFor, save } from "@envoyos/notifications/Preferences"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { Conflict, Forbidden, Unavailable } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { Clock, Effect } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { context, currentOwner, transact } from "../../platform/http/Request.ts"

const failure = Failure.declare(Failure.tooLarge)

const owner = <A, E, R>(work: (id: OwnerId) => Effect.Effect<A, E, R>) =>
  Effect.flatMap(currentOwner, (actor) => work(actor.id)).pipe(failure)

/**
 * Registers operator controls on the authenticated system prefix.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const notifications = (apps: ReadonlyArray<string>) => {
  const write = <A, E, R>(work: (owner: OwnerId) => Effect.Effect<A, E, R>) => owner((id) => transact(apps, work(id)))

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    "notifications",
    (handlers) => handlers.handleAll({
      list: ({ query }) => owner((id) => Inbox.page(id, query)),
      unread: () => owner((id) => Inbox.unread(id)),
      inspect: ({ params }) => owner((id) => Inbox.inspect(id, params.id)),
      read: ({ params }) => write((id) => Effect.gen(function*() {
        const tx = yield* CurrentTransaction
        return yield* Inbox.markRead(tx, id, params.id)
      })),
      readAll: () => write((id) => Effect.gen(function*() {
        const tx = yield* CurrentTransaction
        return yield* Inbox.markRead(tx, id)
      })),
      test: () => owner(Inbox.test),
      preferences: () =>
        owner((id) =>
          Effect.gen(function*() {
            const db = yield* Database
            const rows = yield* db.transaction((tx) => rulesFor(tx, id))

            return rows.map(({ app, category, rule }) => ({ app, category, rule }))
          })
        ),
      save: ({ payload }) => write((id) => Effect.gen(function*() {
        const tx = yield* CurrentTransaction
        return yield* save(tx, id, payload)
      })),
      channels: () => owner(Channels.list),
      // A channel kind without server settings accepts registrations, but every send to it fails.
      configured: () =>
        owner(() =>
          Effect.gen(function*() {
            const { email, sms, push } = yield* NotificationsConfig
            const { token } = yield* TelegramConfig

            return {
              email: email !== undefined && email.provider !== "off",
              sms: sms !== undefined,
              push: push !== undefined,
              telegram: token !== undefined
            }
          })
        ),
      telegramCheck: () =>
        owner((id) =>
          Effect.gen(function*() {
            const state = yield* Pairing.check(yield* Pairing.linked(id))

            return { state, checkedAt: yield* Clock.currentTimeMillis }
          })
        ),
      telegramInvite: () =>
        owner((id) =>
          Effect.gen(function*() {
            const state = yield* Pairing.check(undefined)

            // Only an unlinked bot accepts a new chat. A linked one must be unlinked first.
            if (state === "unconfigured" || state === "unavailable") return yield* new Unavailable()
            if (state !== "unlinked") return yield* new Conflict()

            const link = yield* Pairing.invite(id)
            if (!link) return yield* new Unavailable()

            return link
          })
        ),
      // The verification code goes out after the channel commits.
      register: ({ payload }) =>
        write(() => Effect.gen(function*() {
          const { origin } = yield* RequestContext
          return yield* Channels.register(payload, origin)
        })).pipe(Effect.flatten),
      verify: ({ params, payload }) => write(() => Channels.verify(params.id, payload.code)),
      disable: ({ params }) => write(() => Channels.disable(params.id))
    })
  )

  return { group, layer }
}

/**
 * Uses the trusted request origin rather than accepting one in the subscription payload.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pushRegistration = (apps: ReadonlyArray<string>, app: string) => {
  const group = pushGroup(app).prefix(`/${app}`)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    group.identifier,
    (handlers) =>
      handlers.handleAll({
        // Only a server holding all three VAPID settings can sign a push, so only it hands out the public key.
        key: () =>
          Effect.flatMap(
            NotificationsConfig,
            ({ push }) => push ? Effect.succeed({ publicKey: push.publicKey }) : Effect.fail(new Unavailable())
          ).pipe(failure),
        subscribe: ({ payload }) =>
          transact(
            apps,
            Effect.gen(function*() {
              const request = yield* HttpServerRequest.HttpServerRequest
              const origin = request.headers.origin

              // OwnerSession already requires an Origin on POST, so this only guards a misrouted request.
              if (!origin) return yield* new Forbidden()

              return yield* Channels.register(payload, origin)
            })
          ).pipe(Effect.flatten, failure),
        // A service worker renews without a session, so the request starts its own transaction as an anonymous caller.
        renew: Effect.fnUntraced(function*({ payload }) {
          const db = yield* Database
          const request = yield* HttpServerRequest.HttpServerRequest
          const origin = request.headers.origin

          if (!origin) return yield* new Forbidden()

          return yield* db.transaction((tx) =>
            Effect.flatMap(context(tx, request, apps), (inRequest) => inRequest(Channels.renew(payload, origin)))
          )
        }, failure)
      })
  )

  return { group, layer }
}
