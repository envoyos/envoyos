/**
 * Trusted notification controls for the system owner and authorized device origins.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { inbox, pushGroup } from "@envoyos/api/Notifications"
import { type Call, denied } from "@envoyos/identity/Contract"
import * as Channels from "@envoyos/notifications/Channels"
import * as Inbox from "@envoyos/notifications/Inbox"
import { save } from "@envoyos/notifications/Preferences"
import { preferences } from "@envoyos/notifications/Schema"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { TelegramConfig } from "@envoyos/telegram/TelegramConfig"
import { eq } from "drizzle-orm"
import { Clock, Config, Effect } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { session } from "../identity/BrowserSession.ts"
import { access, failure, owner } from "../system/Access.ts"

const transact =
  (apps: ReadonlyArray<string>, app: string) =>
  <A, E, R>(
    work: (call: Call, id: string) => Effect.Effect<A, E, R>
  ) =>
    session<A, unknown, R>(apps, app, (call) => call.actor?.kind === "owner" ? work(call, call.actor.id) : denied).pipe(
      Effect.catch(failure)
    )

/**
 * Registers operator controls on the authenticated system prefix.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const notifications = (apps: ReadonlyArray<string>) => {
  const authorized = owner(apps)
  const write = transact(apps, "system")

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(inbox),
    "notifications",
    (handlers) => handlers.handleAll({
      list: ({ query }) => authorized((id) => Inbox.list(id, query)),
      unread: () => authorized((id) => Inbox.unread(id)),
      inspect: ({ params }) => authorized((id) => Inbox.inspect(id, params.id)),
      read: ({ params }) => write((call, id) => Inbox.markRead(call.tx, id, params.id)),
      readAll: () => write((call, id) => Inbox.markRead(call.tx, id)),
      test: () => authorized(Inbox.test),
      preferences: () =>
        write((call, id) =>
          call.tx.select({ app: preferences.app, category: preferences.category, rule: preferences.rule }).from(
            preferences
          ).where(eq(preferences.owner, id))
        ),
      save: ({ payload }) => write((call, id) => save(call.tx, id, payload)),
      channels: () => authorized(Channels.list),
      telegramCheck: () => authorized((id) => Effect.gen(function*() {
        const state = yield* Pairing.check(yield* Pairing.linked(id))

        return { state, checkedAt: yield* Clock.currentTimeMillis }
      })),
      telegramInvite: () => access(apps, "system")((actor) =>
        Effect.gen(function*() {
          if (!actor.fresh) return HttpServerResponse.jsonUnsafe({ _tag: "Forbidden" }, { status: 403 })

          const state = yield* Pairing.check(undefined)
          if (state !== "unlinked") return yield* Effect.fail("Telegram unavailable")
          const link = yield* Pairing.invite(actor.id)
          return link ?? (yield* Effect.fail("Telegram unavailable"))
        }).pipe(Effect.provide(TelegramConfig.layer))
      ),
      register: ({ payload }) => write((call) => Channels.register(call, payload, call.origin)),
      verify: ({ params, payload }) => write((call) => Channels.verify(call, params.id, payload.code)),
      disable: ({ params }) => write((call) => Channels.disable(call, params.id))
    })
  )

  return { group: inbox, layer }
}

/**
 * Uses the trusted request origin rather than accepting one in the subscription payload.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pushRegistration = (apps: ReadonlyArray<string>, app: string) => {
  const name = "push:" + app
  const group = pushGroup(name).prefix(`/${app}`)
  const write = transact(apps, app)

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), name, (handlers) => handlers.handleAll({
    key: () => write(() => Effect.map(Config.NonEmptyString("VAPID_PUBLIC_KEY"), (publicKey) => ({ publicKey }))),
    subscribe: ({ payload }) => write(Effect.fnUntraced(function*(call) {
      const request = yield* HttpServerRequest.HttpServerRequest
      const origin = request.headers.origin

      if (!origin) return yield* denied

      return yield* Channels.register(call, payload, origin)
    }))
  }))

  return { group, layer }
}
