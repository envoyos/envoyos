/**
 * Outbound application worker. Persist the assignment ID in the same transaction as the local mutation.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import type { Manifest } from "@envoyos/sdk/Application"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { Assignment, Command, leaseMs } from "@envoyos/sdk/Jobs"
import { Cause, Clock, Config, Context, Effect, Exit, Option, Redacted, Schema, Stream, Tracer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { randomUUID } from "node:crypto"
import { workers } from "./Readiness.ts"

import { InstalledSession, IssuerUnavailable } from "./Installed.ts"
import { readStream, readValue } from "./ServiceResponse.ts"

/**
 * A lease loss interrupts application work. A transport failure leaves recovery to the scheduler. `Rejected` means
 * the issuer refused the job output and closed the run without a retry.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class WorkerError extends Schema.TaggedError<WorkerError>()("WorkerError", {
  reason: Schema.Literals(["Configuration", "Denied", "LeaseLost", "Rejected", "Unavailable"])
}) {}

type Operation = typeof Command.Type["operation"]
const transport = Context.Reference<((operation: Operation) => Effect.Effect<unknown, WorkerError>) | undefined>(
  "Worker.transport",
  { defaultValue: () => undefined }
)

/**
 * Publish or notify under a signed job grant and live lease. Use a stable key across attempts.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const service = Effect.fn("Worker.service")(
  function*(
    assignment: typeof Assignment.Type,
    capability: "notifications.send" | "events.publish",
    resource: string,
    payload: Schema.Json
  ) {
    const send = yield* transport
    if (!send) return yield* new WorkerError({ reason: "Configuration" })
    const result = yield* send({
      _tag: "Service",
      id: assignment.id,
      generation: assignment.generation,
      capability,
      resource,
      payload
    })
    if (typeof result !== "string") return yield* new WorkerError({ reason: "Unavailable" })
    return result
  }
)

/**
 * Return a JSON result for a signed job name. Access denials end the run. Other failures allow bounded retries.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Work<R = never> = (assignment: typeof Assignment.Type) => Effect.Effect<Schema.Json, unknown, R>

/**
 * Claim jobs over outbound HTTPS with one long poll per slot. Interrupt the effect to shut down. A refused claim stops
 * every slot with `Denied`. A refusal for one run ends only that run's lease.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const run = Effect.fn("Worker.run")(function*<R>(
  manifest: Manifest,
  handlers: Readonly<Record<string, Work<R>>>,
  capacity = 2
) {
  const issuer = yield* Config.schema(Schema.NonEmptyString, "ENVOYOS_ISSUER")
  const installation = yield* Config.schema(Schema.String.check(Schema.isUUID()), "ENVOYOS_INSTALLATION")
  const credential = yield* Config.Redacted("ENVOYOS_CREDENTIAL")
  const client = yield* HttpClient.HttpClient
  const worker = randomUUID()
  const origin = Option.getOrUndefined(yield* Config.option(Config.NonEmptyString("ENVOYOS_ORIGIN")))
  const binding = { issuer, installation, origin, application: manifest.id }

  if (
    !/^[\w.-]{32,256}$/.test(Redacted.value(credential)) || !Number.isInteger(capacity) || capacity < 1 ||
    capacity > 32 || !URL.canParse(issuer) ||
    new URL(issuer).origin !== issuer || !issuer.startsWith("https://api.") || !manifest.jobs?.length ||
    manifest.jobs.some(({ name }) => !Object.hasOwn(handlers, name))
  ) {
    return yield* new WorkerError({ reason: "Configuration" })
  }

  const request = Effect.fnUntraced(
    function*(operation: typeof Command.Type["operation"]) {
      const response = yield* client.execute(
        HttpClientRequest.post(issuer + "/installed/worker").pipe(
          HttpClientRequest.bearerToken(credential),
          HttpClientRequest.bodyJsonUnsafe({
            installation,
            application: manifest.id,
            release: manifest.version,
            operation,
            worker
          })
        )
      ).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }))
      if (response.status !== 200) {
        return yield* new WorkerError({
          reason: response.status === 401 || response.status === 403
            ? "Denied"
            : response.status === 409
            ? "LeaseLost"
            : response.status === 422
            ? "Rejected"
            : "Unavailable"
        })
      }

      return response
    },
    Effect.tap(() =>
      Effect.sync(() => {
        workers.set(manifest, { at: Date.now(), connected: true })
      })
    ),
    Effect.tapError(() =>
      Effect.sync(() => {
        workers.set(manifest, { at: Date.now(), connected: false })
      })
    ),
    Effect.mapError((error) => error instanceof WorkerError ? error : new WorkerError({ reason: "Unavailable" }))
  )

  const send = Effect.fnUntraced(
    function*(operation: Operation) {
      const response = yield* request(operation)

      return yield* response.json
    },
    (effect, operation) => Effect.timeout(effect, operation._tag === "Service" ? "3 minutes" : "18 seconds"),
    Effect.mapError((error) => error instanceof WorkerError ? error : new WorkerError({ reason: "Unavailable" }))
  )

  const step = Effect.gen(function*() {
    let confirmedAt = yield* Clock.currentTimeMillis
    const reply = yield* send({ _tag: "Claim" })
    if (reply === null) return

    const assignment = yield* Schema.decodeUnknownEffect(Assignment)(reply)
    const { id, generation, job, version, deadline, traceId, parentSpanId } = assignment
    if (!manifest.jobs?.some((item) => item.name === job && item.version === version)) {
      return yield* new WorkerError({ reason: "Configuration" })
    }

    const remaining = deadline - (yield* Clock.currentTimeMillis)
    if (remaining <= 0) return

    // Count network time against the lease. Only an acknowledged renewal extends it.
    const renew = Effect.gen(function*() {
      const left = confirmedAt + leaseMs - (yield* Clock.currentTimeMillis)
      if (left <= 0) return yield* new WorkerError({ reason: "LeaseLost" })
      yield* Effect.gen(function*() {
        yield* Effect.sleep("12 seconds")
        const sent = yield* Clock.currentTimeMillis
        yield* send({ _tag: "Renew", id, generation })
        confirmedAt = sent
      }).pipe(
        Effect.catchIf(
          (error) => error.reason === "Unavailable",
          () => Effect.logWarning("Worker lease renewal unavailable")
        ),
        // A refusal for this run, such as a paused automation, must not stop the other slots.
        Effect.catchIf(
          (error) => error.reason === "Denied",
          () => Effect.fail(new WorkerError({ reason: "LeaseLost" }))
        ),
        Effect.timeout(left),
        Effect.catchTag("TimeoutError", () => Effect.fail(new WorkerError({ reason: "LeaseLost" })))
      )
    }).pipe(Effect.forever)
    const settle = (operation: Operation) =>
      send(operation).pipe(
        Effect.catchIf(
          (error) => error.reason === "Denied",
          () => Effect.logWarning("Worker run no longer authorized")
        ),
        Effect.catchIf(
          (error) => error.reason === "Rejected",
          () => Effect.logError("Worker output does not match the job output schema")
        )
      )
    const unavailable = (error: WorkerError) =>
      error.reason === "Denied" || error.reason === "LeaseLost" ? new AccessDenied() : new IssuerUnavailable()

    const session = InstalledSession.of({
      installation,
      name: manifest.name,
      revision: generation,
      actor: { id: assignment.owner, kind: "owner", fresh: false },
      csrf: "",
      check: () => Effect.fail(new AccessDenied()),
      invoke: Effect.fnUntraced(function*(capability, resource, payload) {
        const command = { _tag: "Service", id, generation, capability, resource, payload }
        if (!Schema.is(Command.fields.operation)(command) || command._tag !== "Service") {
          return yield* new AccessDenied()
        }

        const response = yield* send(command).pipe(Effect.mapError(unavailable))
        if (capability === "intelligence.use") return yield* readValue(response, binding)
        if (typeof response === "string") return response
        if (!Schema.is(Schema.Struct({ value: Schema.Json }))(response)) return yield* new IssuerUnavailable()

        return response.value
      }),
      stream: (resource, payload) => Stream.unwrap(Effect.gen(function*() {
        const response = yield* request({
          _tag: "Service",
          id,
          generation,
          capability: "intelligence.use",
          resource,
          payload
        }).pipe(
          Effect.mapError(unavailable),
          Effect.timeout("3 minutes"),
          Effect.catchTag("TimeoutError", () => Effect.fail(new IssuerUnavailable()))
        )

        return readStream(response, binding)
      }))
    })

    const perform = Effect.suspend(() => handlers[job](assignment)).pipe(
      Effect.provideService(InstalledSession, session),
      Effect.provideService(transport, send),
      Effect.withSpan("Worker." + job, {
        kind: "consumer",
        attributes: { runId: id, operationId: id, workerId: worker, attempt: generation, installationId: installation },
        ...(traceId && parentSpanId && /^(?!0{32}$)[a-f0-9]{32}$/.test(traceId) &&
            /^(?!0{16}$)[a-f0-9]{16}$/.test(parentSpanId)
          ? { parent: Tracer.externalSpan({ traceId, spanId: parentSpanId }) } :
          { root: true })
      }),
      Effect.timeout(remaining),
      // A defect in one handler fails that run instead of stopping every worker slot.
      Effect.exit
    )

    const result = yield* Effect.raceFirst(perform, renew)
    if (Exit.isFailure(result)) {
      const error = Option.getOrUndefined(Cause.findErrorOption(result.cause))
      const denied = error instanceof AccessDenied ||
        (error instanceof WorkerError || error instanceof ServiceError) && error.reason === "Denied"

      yield* settle({ _tag: "Fail", id, generation, retry: !denied })
      return
    }

    yield* settle({ _tag: "Complete", id, generation, output: result.value })
  }).pipe(
    Effect.catch((error) => {
      if (error instanceof WorkerError && error.reason === "LeaseLost") return Effect.void
      if (error instanceof WorkerError && error.reason === "Unavailable") {
        return Effect.logWarning("Worker transport unavailable").pipe(Effect.andThen(Effect.sleep("5 seconds")))
      }
      return Effect.fail(error)
    }),
    Effect.forever
  )

  yield* Effect.forEach(Array.from({ length: capacity }), () => step, { concurrency: capacity, discard: true })
})
