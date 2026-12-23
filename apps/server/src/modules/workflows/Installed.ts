/**
 * Browser jobs require an owner session. Long polling uses the backend credential without browser cookies.
 * @stability unstable
 * @since 0.0.1
 */
import { decide } from "@envoyos/applications/Access"
import { active } from "@envoyos/applications/Registry"
import { Database } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { allowedTool } from "@envoyos/mcp/Installed"
import { readPhoto } from "@envoyos/notifications/telegram/Photo"
import { linkStatus } from "@envoyos/notifications/TelegramCommands"
import { requiredCapability } from "@envoyos/sdk/Capability"
import { Conflict, Forbidden, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { Unsupported } from "@envoyos/sdk/Installation"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { Command } from "@envoyos/sdk/Jobs"
import { AgentProof, AppCallProof, EventProof, submitIn, TelegramProof } from "@envoyos/workflows/Installed"
import { JobError } from "@envoyos/workflows/Jobs"
import { advance } from "@envoyos/workflows/Journal"
import { dispatch, exchange, workerCredential } from "@envoyos/workflows/Leases"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Array, ByteSize, Effect, Option, Schema, Stream } from "effect"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { context } from "../../platform/http/Request.ts"
import { call } from "../applications/Calls.ts"
import { installedEvents } from "../events/Catchup.ts"
import { publishInstalled } from "../events/Publish.ts"
import { readVersioned } from "../identity/Installed.ts"
import { installedReferences } from "../identity/References.ts"
import { serve } from "../identity/Services.ts"
import { notify, preferencesOf } from "../notifications/Installed.ts"
import { installedStorageOperation as storageOperation } from "../storage/Installed.ts"
import { installedSearch } from "../workspace/AppSearch.ts"
import { project } from "../workspace/InstalledSearch.ts"
import { installedBacklinks } from "../workspace/Links.ts"
import { type Claim, workerDispatch } from "./Availability.ts"
import { jobsIn } from "./Jobs.ts"

// The lease check already found the run, so a run that vanished since then is a lost lease.
const run = <A, E, R>(rows: Effect.Effect<ReadonlyArray<A>, E, R>) =>
  Effect.flatMap(rows, (found) =>
    Option.match(Array.head(found), {
      onNone: () => Effect.fail(new JobError({ reason: "Missing" })),
      onSome: Effect.succeed
    }))

/**
 * Reauthorize on every poll and release the SQL transaction between polls. An empty claim streams a space as a
 * keepalive pulse until work arrives or the hold ends, then the JSON reply. `x-envoyos-claim-hold-ms` carries the
 * hold. Responds 401 for a bad credential, 400 for a malformed command, 403 for a refused installation or run, 404 for
 * a resource the run cannot see, 409 for a lost lease or a stale revision and 422 when the job output breaks its
 * schema. A rejected output closes the run without a retry. A worker waiting for restore activation receives 503.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const workerRoutes = (config: Pick<ServerConfig, "domain" | "suffix">, workers = workerDispatch()) =>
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
      ) return yield* new Unauthorized()

      const headers = { "cache-control": "no-store" }
      const command = yield* request.json.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(8388608)),
        Effect.flatMap(readVersioned(Command)),
        Effect.catch(() => Effect.fail(new Invalid()))
      )
      if (Schema.is(Unsupported)(command)) return HttpServerResponse.jsonUnsafe(command, { headers })

      const db = yield* Database

      const operation = command.operation
      if (operation._tag === "Claim") {
        const check = db.transaction((tx) => Effect.gen(function*() {
          const inRequest = yield* context(tx, request, [])
          const reply = yield* inRequest(dispatch(token, command, allowedTool, linkStatus))

          if (reply === true) return yield* new Invalid()
          return reply
        }))
        const claim = yield* workers.poll(command.installation, command.worker, operation.availability, check)
        if (!claim) return HttpServerResponse.empty({ status: 503, headers })

        const held = { ...headers, "x-envoyos-claim-hold-ms": String(workers.hold) }
        const encode = (batch: Claim) => operation.availability ? batch : batch.assignments[0] ?? null
        if (!Stream.isStream(claim)) return HttpServerResponse.jsonUnsafe(encode(claim), { headers: held })

        // JSON allows leading whitespace. Each pulse keeps the socket and every proxy on the path active.
        return HttpServerResponse.stream(
          claim.pipe(
            Stream.map((item) => item ? JSON.stringify(encode(item)) : " "),
            Stream.encodeText
          ),
          { contentType: "application/json", headers: held }
        )
      }

      // Invalid output ends the run immediately, without consuming another attempt.
      const rejectOutput = operation._tag === "Complete"
        ? {
          ...command,
          operation: { _tag: "Fail" as const, id: operation.id, generation: operation.generation, retry: false }
        }
        : undefined

      // A service step that ran after commit discloses its result only while the worker still holds the lease.
      const leased = db.transaction((check) => Effect.gen(function*() {
        const inRequest = yield* context(check, request, [])
        if ((yield* inRequest(exchange(token, command, allowedTool, linkStatus))) !== true) {
          return yield* new Forbidden()
        }
      }))

      const result = yield* db.transaction((tx) => Effect.gen(function*() {
        const inRequest = yield* context(tx, request, [])
        const { traceId } = yield* inRequest(RequestContext.useSync((current) => current))
        const op = command.operation
        if (op._tag === "Deliver") {
          const app = yield* inRequest(workerCredential(command.installation, token))
          const definition = app.release.manifest.jobs?.find((item) => item.name === op.request.job)
          if (app.slug !== command.application || app.release.manifest.version !== command.release) {
            return yield* new JobError({ reason: "Denied" })
          }
          if (app.revision !== op.revision) return yield* new JobError({ reason: "Conflict" })
          if (!definition?.outbox) return yield* new JobError({ reason: "Denied" })

          // Installed jobs run only for the owner. `submitIn` checks the same principal again.
          const owner = yield* ownerOf(tx, op.owner)
          if (!owner) return yield* new JobError({ reason: "Denied" })

          const current = <A, E, R>(self: Effect.Effect<A, E, R>) =>
            inRequest(
              self.pipe(Effect.provideService(CurrentActor, { kind: "owner" as const, id: owner, fresh: false }))
            )
          const access = yield* current(decide(app, { operation: "jobs.run", resource: op.request.job }))
          if (access.decision !== "allow") return yield* new JobError({ reason: "Denied" })

          return (yield* submitIn(tx, app.id, owner, op.request)).id
        }

        const reply = yield* inRequest(exchange(token, command, allowedTool, linkStatus))
        if (op._tag === "Journal") {
          if (reply !== true) return yield* new Forbidden()
          const app = yield* inRequest(active(command.installation))
          const row = yield* run(tx.select({ job: runs.job }).from(runs).where(eq(runs.id, op.id)))
          const definition = app.release.manifest.jobs?.find((item) => item.name === row.job)
          if (!definition) return yield* new JobError({ reason: "Missing" })

          return yield* advance(tx, op.id, op.action, definition.attempts)
        }

        if (op._tag !== "Service") return reply
        if (reply !== true) return yield* new Forbidden()
        const installation = yield* inRequest(active(command.installation))
        const { principal, checkpoint } = yield* run(
          tx.select({ principal: runs.principal, checkpoint: runs.checkpoint }).from(runs).where(eq(runs.id, op.id))
        )
        // Installed runs act only for the owner, so a service call for any other principal is refused.
        const owner = yield* ownerOf(tx, principal)
        if (!owner) return yield* new Forbidden()

        const current = <A, E, R>(self: Effect.Effect<A, E, R>) =>
          inRequest(self.pipe(Effect.provideService(CurrentActor, { kind: "owner" as const, id: owner, fresh: false })))
        // An app's own references resolve without the grant, so this operation decides its grant itself. The
        // providers are asked after the lease transaction commits, then the lease is checked again.
        if (op.capability === "references.resolve") {
          const resolve = yield* current(installedReferences(installation, op.payload))
          return Effect.gen(function*() {
            const value = yield* resolve
            yield* leased
            return HttpServerResponse.jsonUnsafe({ value }, { headers })
          })
        }
        const authorization = yield* current(decide(installation, {
          operation: requiredCapability(op.capability),
          resource: op.resource
        }))
        if (authorization.decision !== "allow") return yield* new Forbidden()
        if (op.capability === "search.index") {
          return { value: yield* current(project(installation, op.resource, op.payload)) }
        }
        if (op.capability === "links.read") {
          return { value: yield* current(installedBacklinks(installation, op.resource, op.payload)) }
        }
        if (op.capability === "events.read") {
          return { value: yield* current(installedEvents(installation, op.resource, op.payload)) }
        }
        if (op.capability === "search.query") {
          // Providers answer after the lease transaction commits.
          const search = yield* current(installedSearch(installation, op.resource, op.payload))
          return Effect.gen(function*() {
            const value = yield* search
            yield* leased
            return HttpServerResponse.jsonUnsafe({ value }, { headers })
          })
        }
        if (op.capability === "notifications.preferences") {
          // Preferences are read in their own transaction, after the lease transaction commits.
          return Effect.gen(function*() {
            const value = yield* preferencesOf(owner, installation, op.resource, op.payload)
            yield* leased
            return HttpServerResponse.jsonUnsafe({ value }, { headers })
          })
        }
        if (op.capability === "jobs.run") {
          return { value: yield* jobsIn(tx, installation.id, owner, op.resource, op.payload) }
        }
        if (op.capability === "apps.call") {
          // The provider run is submitted and awaited after this lease check commits, then the lease is checked again.
          const origin = { run: op.id, checkpoint }
          return Effect.gen(function*() {
            const value = yield* call(installation, owner, op.resource, op.payload, origin).pipe(
              Effect.catchTag("ServiceError", (error) => Effect.succeed({ failure: error.reason }))
            )
            yield* leased
            return HttpServerResponse.jsonUnsafe({ value }, { headers })
          })
        }
        if (op.capability === "telegram.commands") {
          if (op.payload !== null) return yield* new Invalid()
          if (op.resource === "link") return { value: yield* linkStatus(tx, owner) }
          if (op.resource !== "photo" || !Schema.is(TelegramProof)(checkpoint) || !checkpoint.photo) {
            return yield* new Missing()
          }
          // Release SQL locks before the network call, then recheck the lease and link before disclosing bytes.
          const photo = checkpoint.photo
          return Effect.gen(function*() {
            const value = yield* readPhoto(photo)
            yield* leased
            return HttpServerResponse.jsonUnsafe({ value }, { headers })
          })
        }
        if (op.capability === "intelligence.use") {
          return serve(
            { owner, apps: [installation.id], trace: traceId, fresh: false },
            installation,
            "https://api." + config.domain + config.suffix,
            op.capability,
            op.resource,
            op.payload
          )
        }
        if (op.capability.startsWith("storage.")) {
          const value = yield* current(storageOperation(installation, op.capability, op.resource, op.payload))
          if (!Effect.isEffect(value)) return { value }

          // Provider work runs after the lease transaction commits, so the app's job lock is free meanwhile.
          return Effect.gen(function*() {
            const receipt = yield* value
            yield* leased
            return HttpServerResponse.jsonUnsafe({ value: receipt }, { headers })
          })
        }
        if (op.capability === "notifications.send") {
          return {
            value: yield* notify(
              owner,
              installation,
              op.resource,
              op.payload,
              tx,
              Schema.is(TelegramProof)(checkpoint) && !Schema.is(AppCallProof)(checkpoint) &&
                !Schema.is(AgentProof)(checkpoint) && !Schema.is(EventProof)(checkpoint)
                ? checkpoint.link
                : undefined
            )
          }
        }
        return yield* publishInstalled(
          { owner, apps: [installation.id], trace: traceId, fresh: false },
          installation,
          op.resource,
          op.payload,
          tx
        )
      })).pipe(
        Effect.catchIf(
          (error) =>
            command.operation._tag === "Service" && command.operation.capability === "jobs.run" &&
            error instanceof ServiceError,
          (error) =>
            Effect.succeed({ value: { failure: error instanceof ServiceError ? error.reason : "Unavailable" } })
        ),
        // A rejected service payload does not invalidate the lease.
        Effect.catchIf(
          (error) =>
            command.operation._tag === "Service" && (
              Schema.isSchemaError(error) ||
              error instanceof ServiceError && ["Denied", "Invalid", "Conflict"].includes(error.reason)
            ),
          () => Effect.fail(new JobError({ reason: "Denied" }))
        ),
        Effect.catch((error) =>
          rejectOutput && error instanceof JobError && error.reason === "Invalid"
            ? db.transaction((tx) => Effect.gen(function*() {
              const inRequest = yield* context(tx, request, [])
              yield* inRequest(exchange(token, rejectOutput, allowedTool, linkStatus))

              return Effect.succeed(HttpServerResponse.empty({ status: 422, headers }))
            }))
            : Effect.fail(error)
        )
      )

      if (Effect.isEffect(result)) return yield* result
      return HttpServerResponse.jsonUnsafe(result, { headers })
    }).pipe(Effect.catch((error) => Effect.succeed(HttpServerResponse.empty({
      status: error instanceof Unauthorized
        ? 401
        : error instanceof Invalid
        ? 400
        : error instanceof Forbidden
        ? 403
        : error instanceof Missing
        ? 404
        : error instanceof Conflict
        ? 409
        : error instanceof JobError
        ? error.reason === "Denied" ? 403 : error.reason === "Busy" ? 429 : error.reason === "Invalid" ? 422 : 409
        : 503
    }))))
  )
