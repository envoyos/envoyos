/**
 * The generated `server/Main.ts`: the installed server, or the loopback server for local development.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `server/Main.ts`, which serves the API. With `jobs`, it also runs the worker.
 * @internal
 */
export const main = (jobs: boolean) => `import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { installed } from "@envoyos/runtime/Installed"
import { health, server, web } from "@envoyos/runtime/Server"
import { documentResolver } from "@envoyos/runtime/Sharing"
import { Config, Effect, Layer, Option, Schedule } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import { application } from "../app.ts"
${jobs ? "import { worker } from \"./Automation.ts\"\n" : ""}import { migrations, verifySchema } from "./Migrations.ts"
import { routes } from "./Notes.ts"
import { resolveNote } from "./Sharing.ts"
import { expireTrials, scope } from "./Workspace.ts"

// A browser outside this origin must not be able to write to the local database.
const localOnly = HttpRouter.middleware((route) =>
  Effect.gen(function*() {
    const { headers } = yield* HttpServerRequest.HttpServerRequest
    const { host, origin } = headers

    if (!host || !/^(127\\.0\\.0\\.1|localhost|\\[::1\\])(:\\d+)?$/.test(host) || (origin && origin !== "http://" + host)) {
      return HttpServerResponse.empty({ status: 403 })
    }

    return yield* route
  }), { global: true })

const installedServer = Effect.gen(function*() {
  const auth = yield* installed(application, { allowGuests: true })
  const access = auth.protectWith(scope)

  yield* verifySchema
  yield* Effect.forkChild(expireTrials.pipe(
    Effect.catch((error) => Effect.logWarning("Test workspace cleanup failed", error)),
    Effect.repeat(Schedule.spaced("1 hour"))
  ))

  const browser = application.surfaces.some((surface: string) => surface === "web")
  const app = Layer.mergeAll(
    health(application, verifySchema),
    auth.routes,
    documentResolver(resolveNote),
    routes.pipe(Layer.provide(access)),
    browser ? web(application, { history: ["/notes"] }) : Layer.empty
  )
  const serve = HttpRouter.serve(app, { disableLogger: true }).pipe(Layer.provide(server), Layer.launch)
${
  jobs
    ? `
  // A permanent worker failure ends the process with the server, so the container restarts.
  return yield* Effect.all([serve, worker], { concurrency: "unbounded", discard: true })`
    : `
  return yield* serve`
}
})

const localServer = Effect.gen(function*() {
  yield* Config.Literals(["127.0.0.1", "localhost", "::1"], "HOST").pipe(Config.withDefault("127.0.0.1"))
  yield* migrations

  const app = Layer.mergeAll(routes, health(application, verifySchema, { local: true }), localOnly)
  return yield* HttpRouter.serve(app).pipe(Layer.provide(server), Layer.launch)
})

const program = Effect.gen(function*() {
  const settings = yield* Effect.forEach(
    ["ENVOYOS_ISSUER", "ENVOYOS_ORIGIN", "ENVOYOS_INSTALLATION", "ENVOYOS_CREDENTIAL"],
    (key) => Config.option(Config.Redacted(key))
  )

  return yield* settings.some(Option.isSome) ? installedServer : localServer
})

program.pipe(Effect.scoped, Effect.provide([database, FetchHttpClient.layer]), NodeRuntime.runMain)
`

/**
 * The generated `server/Migrate.ts`, which applies the app's migrations.
 * @internal
 */
export const migrate = `import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { Effect } from "effect"

import { migrations } from "./Migrations.ts"

migrations.pipe(Effect.provide(database), NodeRuntime.runMain)
`
