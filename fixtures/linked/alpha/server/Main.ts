/**
 * Linked Alpha's installed server: the owner's routes, Core's reference resolution and the worker, in one process.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { installed } from "@envoyos/runtime/Installed"
import { resolver } from "@envoyos/runtime/References"
import { health, server } from "@envoyos/runtime/Server"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"

import { application } from "../app.ts"
import { verifySchema } from "./Migrations.ts"
import { resolveNotes, routes } from "./Notes.ts"
import { worker } from "./Work.ts"

const program = Effect.gen(function*() {
  const auth = yield* installed(application)

  yield* verifySchema

  const app = Layer.mergeAll(
    health(application, verifySchema),
    auth.routes,
    resolver(resolveNotes),
    routes.pipe(Layer.provide(auth.protect))
  )
  const serve = HttpRouter.serve(app, { disableLogger: true }).pipe(Layer.provide(server), Layer.launch)

  // A permanent worker failure ends the process with the server, so the container restarts.
  return yield* Effect.all([serve, worker], { concurrency: "unbounded", discard: true })
})

program.pipe(Effect.scoped, Effect.provide([database, FetchHttpClient.layer]), NodeRuntime.runMain)
