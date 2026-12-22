/**
 * Linked Beta's installed server: the owner's routes and the worker for Linked Alpha's events, in one process.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { installed } from "@envoyos/runtime/Installed"
import { health, server } from "@envoyos/runtime/Server"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"

import { application } from "../app.ts"
import { routes } from "./Links.ts"
import { verifySchema } from "./Migrations.ts"
import { worker } from "./Work.ts"

const program = Effect.gen(function*() {
  const auth = yield* installed(application)

  yield* verifySchema

  const app = Layer.mergeAll(
    health(application, verifySchema),
    auth.routes,
    routes.pipe(Layer.provide(auth.protect))
  )
  const serve = HttpRouter.serve(app, { disableLogger: true }).pipe(Layer.provide(server), Layer.launch)

  // A permanent worker failure ends the process with the server, so the container restarts.
  return yield* Effect.all([serve, worker], { concurrency: "unbounded", discard: true })
})

program.pipe(Effect.scoped, Effect.provide([database, FetchHttpClient.layer]), NodeRuntime.runMain)
