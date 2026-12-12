import * as Effect from "effect/Effect"
import { connect } from "../Request.ts"

const base = new URL("/alpha", location.origin)
base.hostname = location.hostname.replace(/^alpha\./, "api.")
if (location.search === "?kit") {
  Effect.tryPromise(() => import("../Kit.tsx")).pipe(Effect.flatMap(({ kit }) => kit("alpha", base)), Effect.runFork)
} else connect("alpha", base, Effect.tryPromise(() => import("./Details.ts"))).pipe(Effect.runFork)
