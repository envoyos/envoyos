import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import { connect } from "../Request.ts"

const base = new URL("/api", location.origin)
if (location.search === "?kit") {
  Effect.tryPromise(() => import("../Kit.tsx")).pipe(
    Effect.flatMap(({ kit }) => kit("beta", base)),
    Effect.provide(FetchHttpClient.layer),
    Effect.runFork
  )
} else connect("beta", base, Effect.tryPromise(() => import("./Details.ts"))).pipe(Effect.runFork)
