import * as Effect from "effect/Effect"
import { connect } from "../Request.ts"

connect("beta", new URL("/api", location.origin), Effect.tryPromise(() => import("./Details.ts"))).pipe(Effect.runFork)
