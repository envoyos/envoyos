/**
 * Request-scoped SDK implementations. Keys and owner policy stay at the issuer.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import { Agents, Preflight, Run, RunStatus } from "@envoyos/sdk/Agents"
import { Binding, Connections, Preview, Response, Setup } from "@envoyos/sdk/Connections"
import { AgentRunId } from "@envoyos/sdk/Identifiers"
import { Chunk, Estimate, Failure, Generation, Intelligence, ServiceError, Usage } from "@envoyos/sdk/Intelligence"
import { Context, Effect, Layer, Schema, Stream } from "effect"

import { InstalledSession } from "./Installed.ts"

const accepted = Schema.Struct({ id: AgentRunId, status: RunStatus })

// The issuer embeds one input per call, so the answer holds exactly one vector.
const embedding = Schema.Struct({
  vectors: Schema.Tuple([Schema.Array(Schema.Finite).check(Schema.isMinLength(1))])
})

const failure = (
  fields: Pick<typeof Failure.Type, "charge" | "receipt" | "constraint"> & { readonly reason: ServiceError["reason"] }
) =>
  new ServiceError({
    reason: fields.reason,
    ...(fields.charge && { charge: fields.charge }),
    ...(fields.receipt && { receipt: fields.receipt }),
    ...(fields.constraint && { constraint: fields.constraint })
  })

const decode = <A>(schema: Schema.Decoder<A>, value: Schema.Json) =>
  Schema.decodeUnknownEffect(Schema.Union([Failure, schema]))(value).pipe(
    Effect.mapError(() => new ServiceError({ reason: "Malformed" })),
    Effect.flatMap((decoded) =>
      Schema.is(Failure)(decoded)
        ? Effect.fail(failure({ ...decoded, reason: decoded.failure }))
        : Effect.succeed(decoded)
    )
  )

const unavailable = (error: unknown) =>
  new ServiceError({ reason: error instanceof AccessDenied ? "Denied" : "Unavailable" })

const invoke = Effect.fnUntraced(function*<A>(
  schema: Schema.Decoder<A>,
  operation: string,
  resource: string,
  payload: Schema.Json
) {
  const session = yield* InstalledSession
  const value = yield* session.invoke(operation, resource, payload).pipe(
    Effect.mapError((error) =>
      operation === "intelligence.use" && !(error instanceof AccessDenied) &&
        Schema.is(Schema.Struct({ action: Schema.Literals(["structured", "generate", "embed"]) }))(payload)
        ? new ServiceError({ reason: "Unknown", charge: "unresolved" })
        : unavailable(error)
    )
  )
  return yield* decode(schema, value)
})

/**
 * Construct per installed request. Each invocation is authorized again by the issuer.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const services = Layer.effectContext(Effect.gen(function*() {
  const session = yield* InstalledSession
  const call = <A>(schema: Schema.Decoder<A>, operation: string, resource: string, payload: Schema.Json) =>
    invoke(schema, operation, resource, payload).pipe(Effect.provideService(InstalledSession, session))

  const intelligence = Intelligence.of({
    availability: (role) => call(Schema.Boolean, "intelligence.use", role, { action: "availability" }),
    estimate: (prompt) => call(Estimate, "intelligence.use", prompt.role, { action: "estimate", prompt }),
    usage: (role, days) => call(Usage, "intelligence.use", role, { action: "usage", days }),
    generate: (prompt, schema) =>
      call(
        Generation,
        "intelligence.use",
        prompt.role,
        schema ? { action: "structured", prompt, schema } : { action: "generate", prompt }
      ),
    structured: (prompt, schema) =>
      call(Generation, "intelligence.use", prompt.role, { action: "structured", prompt, schema }).pipe(
        Effect.flatMap((result) =>
          result.object === undefined
            ? Effect.fail(new ServiceError({ reason: "Malformed" }))
            : Effect.succeed(result.object)
        )
      ),
    embed: (prompt) =>
      call(embedding, "intelligence.use", prompt.role, { action: "embed", prompt }).pipe(
        Effect.map((result) => result.vectors[0])
      ),
    stream: (prompt) => Stream.suspend(() => {
      if (!session.stream) return Stream.fail(new ServiceError({ reason: "Unavailable" }))
      let completed = false
      return session.stream(prompt.role, { action: "stream", prompt }).pipe(
        Stream.mapError((error) =>
          error instanceof AccessDenied
            ? unavailable(error)
            : new ServiceError({ reason: "Interrupted", charge: "unresolved" })
        ),
        Stream.mapEffect((frame) => decode(Chunk, frame)),
        Stream.mapEffect((frame) => frame.type === "failed" ? Effect.fail(failure(frame)) : Effect.succeed(frame)),
        Stream.tap((frame) =>
          Effect.sync(() => {
            completed = frame.type === "completed"
          })
        ),
        Stream.concat(
          Stream.suspend(() =>
            completed ? Stream.empty : Stream.fail(new ServiceError({ reason: "Interrupted", charge: "unresolved" }))
          )
        )
      )
    })
  })
  const list = call(Schema.Array(Binding), "connections.list", "bindings", {})
  const connections = Connections.of({
    list,
    account: (slot) =>
      list.pipe(Effect.map((rows) => rows.filter((row) => row.slot === slot || row.slot.startsWith(slot + ".")))),
    setup: (slot) => call(Setup, "connections.list", "bindings", { setup: slot }),
    status: (id) => call(Setup, "connections.list", "bindings", { status: id }),
    resume: (binding, receipt) => call(Response, "connections.execute", binding, { resume: receipt }),
    preview: (input) => call(Preview, "connections.execute", input.binding, { preview: input }),
    execute: (input) => call(Response, "connections.execute", input.binding, input)
  })
  const agents = Agents.of({
    list: call(Schema.Array(Preflight), "agents.run", "definitions", { action: "list" }),
    submit: (id, input) => call(accepted, "agents.run", id, { action: "submit", input }),
    inspect: (id) => call(Run, "agents.run", id, { action: "inspect" }),
    cancel: (id) => call(accepted, "agents.run", id, { action: "cancel" })
  })

  return Context.make(Intelligence, intelligence).pipe(
    Context.add(Connections, connections),
    Context.add(Agents, agents)
  )
}))
