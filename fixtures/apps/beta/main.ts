/**
 * Starts the beta fixture: the request page, or the kit controls behind `?kit`.
 * @stability unstable
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { connect, showFailure } from "../Request.ts"

const base = new URL("/api", location.origin)

if (location.search === "?kit") {
  Effect.tryPromise(() => import("../Kit.tsx")).pipe(
    Effect.flatMap(({ kit }) => kit("beta", base)),
    Effect.provide(FetchHttpClient.layer),
    showFailure,
    Effect.runFork
  )
} else connect("beta", base, Effect.tryPromise(() => import("./Details.ts"))).pipe(showFailure, Effect.runFork)
