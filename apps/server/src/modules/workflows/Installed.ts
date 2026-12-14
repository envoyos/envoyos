/**
 * Browser jobs require an owner session. Long polling uses the backend credential without browser cookies.
 * @stability unstable
 * @since 0.0.1
 */
import { active } from "@envoyos/applications/Registry"
import { Database } from "@envoyos/database/Database"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { allowedTool } from "@envoyos/mcp/Installed"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { Command, Result, Submission } from "@envoyos/sdk/Jobs"
import { cancel, inspect, submit } from "@envoyos/workflows/Installed"
import { JobError } from "@envoyos/workflows/Jobs"
import { exchange } from "@envoyos/workflows/Leases"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { ByteSize, Effect, Schema } from "effect"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { publishInstalled } from "../events/Publish.ts"
import { context } from "../identity/BrowserSession.ts"
import { notify } from "../notifications/Installed.ts"

const action = Schema.Union([
  Schema.TaggedStruct("Submit", { request: Submission }),
  Schema.TaggedStruct("Inspect", {}),
  Schema.TaggedStruct("Cancel", {})
])

/** @internal */
export const jobs = Effect.fn("Installed.jobs")(
  function*(app: string, owner: string, resource: string, payload: Schema.Json) {
    const command = yield* Schema.decodeUnknownEffect(action, { onExcessProperty: "error" })(payload)

    if (command._tag === "Submit" && resource !== command.request.job) {
      return yield* new ServiceError({ reason: "Denied" })
    }
    if (command._tag === "Cancel") {
      yield* cancel(app, owner, resource)
      return true
    }

    const row = command._tag === "Submit"
      ? yield* submit(app, owner, command.request)
      : yield* inspect(app, owner, resource)

    return yield* Schema.decodeUnknownEffect(Result)(row)
  },
  Effect.catchTag("JobError", (error) => new ServiceError({
    reason: error.reason === "Busy" ? "Limited" : error.reason === "Expired" ? "Conflict" : error.reason
  }))
)

/**
 * Reauthorize on every poll and release the SQL transaction between polls.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const workerRoutes = (config: Pick<ServerConfig, "domain" | "suffix">) =>
  HttpRouter.add(
    "POST",
    "/installed/worker",
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const token = /^Bearer ([\w.-]{32,256})$/.exec(request.headers.authorization ?? "")?.[1]

      if (
        !token || request.headers.host !== "api." + config.domain + config.suffix ||
        request.headers.origin !== undefined ||
        request.headers.cookie !== undefined || request.headers["content-type"]?.split(";")[0] !== "application/json"
      ) return yield* denied

      const command = yield* request.json.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(524288)),
        Effect.flatMap(Schema.decodeUnknownEffect(Command, { onExcessProperty: "error" })),
        Effect.catch(() => denied)
      )
      const db = yield* Database
      const headers = { "cache-control": "no-store" }

      for (let attempt = 0; attempt < 10; attempt++) {
        const result = yield* db.transaction((tx) => Effect.gen(function*() {
          const call = yield* context(tx, request, [])
          const reply = yield* exchange(call, token, command, allowedTool)
          const op = command.operation
          if (op._tag !== "Service") return reply
          if (reply !== true) return yield* denied
          const installation = yield* active(call, command.installation)
          const [{ owner }] = yield* tx.select({ owner: runs.principal }).from(runs).where(eq(runs.id, op.id))
          if (op.capability === "notifications.send") {
            return (yield* notify(owner, installation, op.resource, op.payload, tx)).id
          }
          return yield* publishInstalled(
            { owner, apps: [installation.id], trace: call.traceId, fresh: false },
            installation,
            op.resource,
            op.payload,
            tx
          )
        }))

        if (result !== null) return HttpServerResponse.jsonUnsafe(result, { headers })
        yield* Effect.sleep("1 second")
      }

      return HttpServerResponse.jsonUnsafe(null, { headers })
    }).pipe(Effect.catch((error) => Effect.succeed(HttpServerResponse.empty({
      status: error instanceof Unauthorized
        ? 401
        : error instanceof JobError
        ? error.reason === "Denied" ? 403 : 409
        : 503
    }))))
  )
