/**
 * Outbound application worker. Persist the assignment ID in the same transaction as the local mutation.
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { AccessDenied } from "@envoyos/sdk/Access"
import { protocol } from "@envoyos/sdk/Installation"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { type Assignment, type Availability, Batch, Command, type Lease, leaseMs } from "@envoyos/sdk/Jobs"
import type { Manifest } from "@envoyos/sdk/Manifest"
import { Receipt } from "@envoyos/sdk/Notifications"
import { Cause, Clock, Context, Effect, Exit, Option, Queue, Random, Schema, Stream, Tracer } from "effect"
import { randomUUID } from "node:crypto"

import { issuerClient } from "./Installation.ts"
import { recordWorkerContact } from "./Readiness.ts"
import * as RuntimeConfig from "./RuntimeConfig.ts"
import { journal, StepFailure, Suspended } from "./Workflow.ts"

import { type CallOptions, client } from "./Apps.ts"
import { InstalledSession, IssuerUnavailable } from "./Installed.ts"
import { type IssuerFailure, readFailure, readStream, readValue } from "./ServiceResponse.ts"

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

/**
 * Fails the run at once, without a retry, and shows `message` to whoever called the job: an MCP client receives it as
 * a tool error. Core keeps the first 1 KiB of UTF-8. Never put secrets or data the caller may not see in it.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class JobFailed extends Schema.TaggedError<JobFailed>()("JobFailed", { message: Schema.String }) {}

// The first 1 KiB of UTF-8, cut at a code point. Core refuses a longer message.
const failureMessage = (message: string) => {
  let bytes = 0
  let end = 0

  for (const character of message) {
    bytes += Buffer.byteLength(character)
    if (bytes > 1024) break
    end += character.length
  }

  return message.slice(0, end)
}

// A conflict means another generation holds the lease. Only a limit or an outage is worth sending again.
const workerReason = (failure: IssuerFailure): WorkerError["reason"] => {
  switch (failure._tag) {
    case "Conflict":
    case "StaleRelease":
    case "UploadRejected":
      return "LeaseLost"
    case "RateLimited":
    case "Malformed":
    case "Unavailable":
      return "Unavailable"
    default:
      return "Denied"
  }
}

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
    if (capability === "notifications.send" && Schema.is(Schema.Struct({ value: Receipt }))(result)) {
      return result.value.id
    }
    if (typeof result !== "string") return yield* new WorkerError({ reason: "Unavailable" })
    return result
  }
)

const unavailable = (error: WorkerError) =>
  error.reason === "Denied" || error.reason === "LeaseLost" ? new AccessDenied() : new IssuerUnavailable()

/**
 * Call another app's provided operation under the run's lease and its owner, as `Apps.call` does on the installed
 * session. The job must declare `apps.call`. Reuse `key` across attempts so a retried run joins its earlier call.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const call = Effect.fn("Worker.call")(function*<A = Schema.JsonObject>(
  assignment: typeof Assignment.Type,
  provider: string,
  name: string,
  version: number,
  input: Schema.JsonObject,
  options: CallOptions<A>
) {
  const send = yield* transport
  if (!send) return yield* new WorkerError({ reason: "Configuration" })

  const apps = client(Effect.fnUntraced(function*(resource, payload) {
    const { id, generation } = assignment
    const result = yield* send({ _tag: "Service", id, generation, capability: "apps.call", resource, payload }).pipe(
      Effect.mapError(unavailable)
    )
    if (!Schema.is(Schema.Struct({ value: Schema.Json }))(result)) return yield* new IssuerUnavailable()

    return result.value
  }))

  return yield* apps.call(provider, name, version, input, options)
})

/**
 * Return a JSON result for a signed job name. Access denials end the run. Other failures allow bounded retries.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Work<E = never, R = never> = (assignment: typeof Assignment.Type) => Effect.Effect<Schema.Json, E, R>

/**
 * Claim jobs over outbound HTTPS with one cancellable wait per worker. Interrupt the effect to shut down. An outage or a
 * malformed claim reply backs off for 2 to 5 seconds and claims again. A refused claim stops every slot with `Denied`,
 * and a manifest mismatch with `Configuration`. A refusal for one run ends only that run's lease.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const run = Effect.fn("Worker.run")(function*<E, R>(
  manifest: Manifest,
  handlers: Readonly<Record<string, Work<E, R>>>,
  requested = 2
) {
  const issuer = yield* RuntimeConfig.issuer
  const installation = yield* RuntimeConfig.installation
  const credential = yield* RuntimeConfig.credential
  const post = yield* issuerClient(issuer, credential)
  const worker = randomUUID()
  const origin = Option.getOrUndefined(yield* RuntimeConfig.optionalOrigin)
  const binding = { issuer, installation, origin, application: manifest.id }

  if (
    !Number.isInteger(requested) || requested < 1 || requested > 32 || !manifest.jobs?.length ||
    manifest.jobs.some(({ name }) => !Object.hasOwn(handlers, name))
  ) {
    return yield* new WorkerError({ reason: "Configuration" })
  }

  const client = yield* Effect.serviceOption(PgClient.PgClient)
  const maximum = Option.isSome(client)
    ? (yield* client.value.poolStats).max
    : Option.getOrUndefined(yield* RuntimeConfig.poolMax)
  if (maximum !== undefined && maximum < (manifest.database?.minimum ?? 1)) {
    return yield* new WorkerError({ reason: "Configuration" })
  }

  const reserved = (manifest.database?.listeners ?? 0) + (manifest.database?.workflows ?? 0)
  const capacity = maximum === undefined
    ? requested
    : Math.min(requested, Math.max(1, Math.floor((maximum - reserved) / 2)))

  const request = Effect.fnUntraced(
    function*(operation: typeof Command.Type["operation"]) {
      const response = yield* post("worker", {
        protocol,
        installation,
        application: manifest.id,
        release: manifest.version,
        operation,
        worker
      })
      if (response.status === 422) return yield* new WorkerError({ reason: "Rejected" })
      if (response.status !== 200) return yield* new WorkerError({ reason: workerReason(yield* readFailure(response)) })

      return response
    },
    Effect.tap(() => recordWorkerContact(true)),
    Effect.tapError(() => recordWorkerContact(false)),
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

  // An empty claim stays open for the server's hold, `x-envoyos-claim-hold-ms`, while the server pulses a space. A
  // lease handed out after a wait started at most one claim check and one network delay before the last pulse
  // arrived, which the 45-second lease and 12-second renewals absorb. A reply without a pulse leased after the send.
  const claim = Effect.fnUntraced(
    function*(availability: typeof Availability.Type) {
      const sent = yield* Clock.currentTimeMillis
      const response = yield* request({ _tag: "Claim", availability }).pipe(Effect.timeout("18 seconds"))
      const hold = Number(response.headers["x-envoyos-claim-hold-ms"])
      let granted = sent
      let body = ""

      yield* response.stream.pipe(
        Stream.decodeText,
        Stream.runForEach((chunk) =>
          Effect.gen(function*() {
            const at = yield* Clock.currentTimeMillis
            yield* recordWorkerContact(true)
            if (chunk.trim() === "") granted = at
            body += chunk
          })
        ),
        Effect.timeout(Number.isSafeInteger(hold) && hold > 0 ? hold + 30000 : 30000)
      )

      return { granted, batch: yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Batch))(body) }
    },
    // A malformed reply is a broken hop, not a refusal, so the dispatcher backs off and claims again.
    Effect.catchIf(
      (error) => !(error instanceof WorkerError),
      () => Effect.fail(new WorkerError({ reason: "Unavailable" }))
    )
  )

  const execute = Effect.fnUntraced(function*(lease: typeof Lease.Type, confirmedAt: number) {
    const { installationRevision, restoreGeneration: _, ...assignment } = lease
    const { id, generation, job, deadline, traceId, parentSpanId } = assignment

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

    // Core refuses an undeclared capability too. Refusing here keeps a job that never declared `apps.call` from asking.
    const declaration = manifest.jobs?.find((item) => item.name === job && item.version === assignment.version)
    const calls = !!declaration?.capabilities?.includes("apps.call") ||
      !!declaration?.optionalCapabilities?.includes("apps.call")
    const leased = (operation: Operation) =>
      operation._tag === "Service" && operation.capability === "apps.call" && !calls
        ? Effect.fail(new WorkerError({ reason: "Denied" }))
        : send(operation)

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

    const session = InstalledSession.of({
      installation,
      name: manifest.name,
      revision: installationRevision,
      actor: { id: assignment.owner, kind: "owner", fresh: false },
      csrf: "",
      check: () => Effect.fail(new AccessDenied()),
      invoke: Effect.fnUntraced(function*(capability, resource, payload) {
        const command = { _tag: "Service", id, generation, capability, resource, payload }
        if (!Schema.is(Command.fields.operation)(command) || command._tag !== "Service") {
          return yield* new AccessDenied()
        }

        const response = yield* leased(command).pipe(Effect.mapError(unavailable))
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
      Effect.provideService(transport, leased),
      Effect.provideService(journal, (action) => send({ _tag: "Journal", id, generation, action })),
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
      if (error instanceof Suspended) return

      const denied = error instanceof AccessDenied || error instanceof StepFailure && error.reason !== "retryable" ||
        (error instanceof WorkerError || error instanceof ServiceError) && error.reason === "Denied"

      if (error instanceof JobFailed) {
        const message = failureMessage(error.message)

        yield* settle({ _tag: "Fail", id, generation, retry: false, ...message && { message } })
        return
      }

      yield* settle({ _tag: "Fail", id, generation, retry: !denied })
      return
    }

    yield* settle({ _tag: "Complete", id, generation, output: result.value })
  })

  const completed = yield* Queue.unbounded<void>()
  let free = capacity
  let observed = 0

  const dispatch = Effect.gen(function*() {
    free += (yield* Queue.takeBetween(completed, free === 0 ? 1 : 0, capacity)).length

    const { granted, batch } = yield* claim({ capacity: free, observed })

    if (
      batch.assignments.length > free ||
      batch.assignments.some(({ job, version, installation: target }) =>
        target !== installation ||
        !manifest.jobs?.some((item) => item.name === job && item.version === version)
      )
    ) return yield* new WorkerError({ reason: "Configuration" })

    observed = batch.generation
    free -= batch.assignments.length

    for (const assignment of batch.assignments) {
      yield* execute(assignment, granted).pipe(
        Effect.catch((error) =>
          error.reason === "LeaseLost" ? Effect.void : Effect.logWarning("Worker settlement unavailable")
        ),
        Effect.ensuring(Queue.offer(completed, undefined)),
        Effect.forkScoped
      )
    }
  }).pipe(
    Effect.catchIf(
      (error) => error instanceof WorkerError && error.reason === "Unavailable",
      () => Effect.gen(function*() {
        yield* Effect.logWarning("Worker transport unavailable")
        yield* Effect.sleep(yield* Random.nextIntBetween(2000, 5001))
      })
    ),
    Effect.forever
  )

  return yield* Effect.scoped(dispatch)
})

export { dispatchOutbox, sender } from "./OutboxDelivery.ts"
