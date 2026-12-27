/**
 * Handlers that confirm the signed-in owner with a password or a passkey and refresh the session's verified time.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityConfirm, systemConfirm } from "@envoyos/api/Confirm"
import { audit, RequestContext } from "@envoyos/identity/Contract"
import { beginConfirm, matchesPasskey, spendConfirm } from "@envoyos/identity/passkeys/Confirm"
import { matchesPassword } from "@envoyos/identity/passkeys/Password"
import { appCookie, confirm, familyCookie, resolve } from "@envoyos/identity/Sessions"
import { Challenge, type Confirmation } from "@envoyos/protocol/Identity"
import {
  Conflict,
  Forbidden,
  Invalid,
  Missing,
  PayloadTooLarge,
  RateLimited,
  Unauthorized,
  Unavailable
} from "@envoyos/sdk/Errors"
import { Effect, Schema } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { currentOwner, transact } from "../../platform/http/Request.ts"
import { rateLimited, retryAfter } from "../../platform/ratelimit/Sensitive.ts"
import { hasherBusy } from "./Ceremony.ts"
import { declareOnly } from "./HomeSession.ts"

const declared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized
)

const handlers = (config: ServerConfig, surface: "system" | "family") => {
  const apps = config.apps.map((app) => app.id)
  const { console: consoleOrigin, home } = config.branding.origins

  // Passkeys belong to the Home host, whichever host answers. Console may ask for them as a related origin.
  const related = surface === "system" ? [consoleOrigin] : []
  const atHome = Effect.updateService(RequestContext, (request) => ({ ...request, origin: home }))

  const session = Effect.gen(function*() {
    const { cookies, headers } = yield* HttpServerRequest.HttpServerRequest
    const found = surface === "system"
      ? yield* resolve(cookies[appCookie("system")], "system", headers.host)
      : yield* resolve(cookies[familyCookie])

    return found ? found.id : yield* new Unauthorized()
  })

  // The identity gate already charged the attempt on Home.
  const admit = Effect.fnUntraced(function*(operation: string) {
    const retry = surface === "system" ? yield* retryAfter(operation) : 0
    if (retry) return yield* rateLimited(retry)
  })

  const proven = Effect.fnUntraced(function*(proof: typeof Confirmation.Type) {
    if ("password" in proof) return yield* matchesPassword(proof.password)

    const { id } = yield* currentOwner
    // The challenge is spent in its own transaction, so a response that fails verification cannot retry it.
    if (!(yield* transact(apps, spendConfirm(id, proof.challenge)))) return false

    return yield* transact(apps, matchesPasskey(id, proof.challenge, proof.credential, related).pipe(atHome))
  })

  return {
    begin: Effect.fnUntraced(function*() {
      if (!config.branding.passkeys) return yield* new Forbidden()

      yield* admit("confirm-begin")
      const { id } = yield* currentOwner
      const started = yield* transact(apps, beginConfirm(id).pipe(atHome))

      // WebAuthn options leave unset fields `undefined`, which JSON drops and `Schema.Json` rejects. The server built
      // these options, so options that do not decode are a defect.
      return yield* Schema.decodeUnknownEffect(Challenge)(JSON.parse(JSON.stringify(started))).pipe(Effect.orDie)
    }, declared),
    confirm: Effect.fnUntraced(
      function*({ payload }: { readonly payload: typeof Confirmation.Type }) {
        yield* admit("confirm")

        if (!(yield* proven(payload))) {
          const { id } = yield* currentOwner
          yield* transact(apps, audit("confirm", id, "deny"))

          return yield* new Invalid({ field: "password" in payload ? "password" : "credential" })
        }

        yield* transact(apps, Effect.flatMap(session, confirm))

        return { ok: true } as const
      },
      hasherBusy,
      declared
    )
  }
}

/**
 * Serves the confirmation Console asks for on the API host.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const systemConfirmRoutes = (config: ServerConfig) => {
  const { begin, confirm } = handlers(config, "system")

  return {
    group: systemConfirm,
    layer: HttpApiBuilder.group(
      HttpApi.make("workspace").add(systemConfirm),
      "systemConfirm",
      (group) =>
        group.handleAll({
          // The middleware refused a stale sign-in already.
          "confirm-check": () => Effect.succeed({ ok: true } as const),
          "confirm-begin": begin,
          confirm
        })
    )
  }
}

/**
 * Serves the confirmation the account pages ask for on Home.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const identityConfirmRoutes = (config: ServerConfig) => {
  const { begin, confirm } = handlers(config, "family")

  return {
    group: identityConfirm,
    layer: HttpApiBuilder.group(
      HttpApi.make("workspace").add(identityConfirm),
      "identityConfirm",
      (group) => group.handleAll({ "confirm-begin": begin, confirm })
    )
  }
}
