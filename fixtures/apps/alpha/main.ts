/**
 * Starts the alpha fixture: the request page, or the kit controls behind `?kit`.
 * @stability unstable
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { connect, showFailure } from "../Request.ts"

const base = new URL("/alpha", location.origin)
base.hostname = location.hostname.replace(/^alpha\./, "api.")

if (location.search === "?kit") {
  Effect.tryPromise(() => import("../Kit.tsx")).pipe(
    Effect.flatMap(({ kit }) => kit("alpha", base)),
    Effect.provide(FetchHttpClient.layer),
    showFailure,
    Effect.runFork
  )
} else connect("alpha", base, Effect.tryPromise(() => import("./Details.ts"))).pipe(showFailure, Effect.runFork)
