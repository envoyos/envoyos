/**
 * Typed clients for the operations another application provides. `envoyos app contract` generates a `Contract` from
 * the provider's signed release, with Effect schemas for each operation version's input and output and the digest
 * Core compares. `client` binds that contract to an `apps.call` channel, so a caller encodes a typed input and gets
 * back a decoded output.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Ref, Result, Schema } from "effect"

import { canonical } from "./Canonical.ts"
import { RunId } from "./Identifiers.ts"
import { ServiceError } from "./Intelligence.ts"
import type { AppCallReply } from "./Operations.ts"

/**
 * One generated operation version. `digest` is `contractDigest` of the provider's job schemas and risk. A deprecated
 * version still works until the provider removes it, and `replacement` names the version to move to.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Operation {
  readonly name: string
  readonly version: number
  readonly risk: "read" | "write"
  readonly approval?: "always" | undefined
  readonly digest: string
  readonly deprecated?: {
    readonly message: string
    readonly replacement?: { readonly name: string; readonly version: number } | undefined
  } | undefined
  readonly input: Schema.Codec<unknown, Schema.JsonObject>
  readonly output: Schema.Codec<unknown, unknown>
}

/**
 * What one provider, named by its manifest id, offers other apps: each operation name, then each version as `v1`,
 * `v2` and so on.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Contract {
  readonly app: string
  readonly operations: { readonly [name: string]: { readonly [version: `v${number}`]: Operation } }
}

/**
 * One operation version of one provider.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Target {
  readonly provider: string
  readonly name: string
  readonly version: number
}

/**
 * A call's run as Core reports it. `output` is present only once the run has succeeded.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Run<A = Schema.JsonObject> extends Target {
  readonly run: RunId
  readonly status: AppCallReply["status"]
  readonly output?: A
}

/**
 * An `apps.call` channel: the runtime's `Apps` service in a request or worker run, or a fake in tests and previews.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Caller<E = never, R = never> {
  readonly call: <A>(
    provider: string,
    name: string,
    version: number,
    input: Schema.JsonObject,
    options: {
      readonly key: string
      readonly waitMs?: number | undefined
      readonly output?: Schema.Decoder<A> | undefined
      readonly contract?: string | undefined
    }
  ) => Effect.Effect<Run<A>, E, R>
  readonly inspect: <A>(run: Target & Pick<Run, "run">, output?: Schema.Decoder<A>) => Effect.Effect<Run<A>, E, R>
  readonly cancel: (run: Target & Pick<Run, "run">) => Effect.Effect<Run, E, R>
}

/**
 * The typed calls of one operation version. `key` makes a call idempotent and `waitMs` bounds how long Core waits for
 * the run, as in `Apps.call`. An input the generated schema cannot encode fails with `ServiceError` `Invalid` before
 * anything is sent, and its `detail` names the schema issue.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Bound<O extends Operation, E, R> {
  readonly call: (
    input: O["input"]["Type"],
    options: { readonly key: string; readonly waitMs?: number | undefined }
  ) => Effect.Effect<Run<O["output"]["Type"]>, E | ServiceError, R>
  readonly inspect: (run: Pick<Run, "run">) => Effect.Effect<Run<O["output"]["Type"]>, E, R>
  readonly cancel: (run: Pick<Run, "run">) => Effect.Effect<Run, E, R>
}

/**
 * A contract bound to a caller, as `client.<name>.v<version>`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Client<C extends Contract, E, R> = {
  readonly [Name in keyof C["operations"]]: {
    readonly [Version in keyof C["operations"][Name]]: C["operations"][Name][Version] extends Operation
      ? Bound<C["operations"][Name][Version], E, R>
      : never
  }
}

const bind = <E, R>(app: string, operation: Operation, caller: Caller<E, R>) => {
  const { name, version, output, digest } = operation
  const target = { provider: app, name, version }

  return {
    call: (input, options) =>
      Schema.encodeEffect(operation.input)(input).pipe(
        Effect.mapError((error) => new ServiceError({ reason: "Invalid", detail: error.message.slice(0, 200) })),
        Effect.flatMap((encoded) => caller.call(app, name, version, encoded, { ...options, output, contract: digest }))
      ),
    inspect: (run) => caller.inspect({ ...target, run: run.run }, output),
    cancel: (run) => caller.cancel({ ...target, run: run.run })
  } satisfies Bound<Operation, E, R>
}

/**
 * Binds a generated contract to an `apps.call` channel. Each call encodes its input with the generated input schema
 * and decodes the output with the generated output schema. Core still checks the owner's link and the provider's
 * contract on every call.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const client = <const C extends Contract, E, R>(contract: C, caller: Caller<E, R>): Client<C, E, R> =>
  Object.fromEntries(
    Object.entries(contract.operations).map(([name, versions]) => [
      name,
      Object.fromEntries(
        Object.entries(versions).map(([version, operation]) => [version, bind(contract.app, operation, caller)])
      )
    ])
  ) as Client<C, E, R>

/**
 * A fake provider's answers for tests and previews: one handler per operation version, as `<name>.v<version>`. A
 * handler gets the decoded input and returns the output. A handler that fails ends its run `failed`, as a failing
 * provider job does. An operation version without a handler answers `Missing`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Handlers<C extends Contract, R = never> = {
  readonly [Name in keyof C["operations"]]?: {
    readonly [Version in keyof C["operations"][Name]]?: C["operations"][Name][Version] extends Operation ? (
        input: C["operations"][Name][Version]["input"]["Type"]
      ) => Effect.Effect<C["operations"][Name][Version]["output"]["Type"], unknown, R>
      : never
  }
}

/**
 * One fake provider: the generated contract it answers for and its handlers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Fake<R = never> {
  readonly contract: Contract
  readonly handlers: Handlers<Contract, R>
}

/**
 * Pairs a generated contract with handlers typed by it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const fake = <const C extends Contract, R = never>(contract: C, handlers: Handlers<C, R>): Fake<R> => ({
  contract,
  handlers: handlers as Handlers<Contract, R>
})

/**
 * The reasons a simulated call fails with, as Core would answer them: `Missing` for an operation version the fake does
 * not answer or an unknown run, `Conflict` for a changed contract digest or a key reused with another input, `Invalid`
 * for an input the generated schema refuses and `Malformed` for an output the caller's schema refuses.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export type SimulationError = ServiceError<"Invalid" | "Missing" | "Conflict" | "Malformed">

interface Stored {
  readonly target: Target
  readonly key: string
  readonly input: string
  readonly run: RunId
  readonly status: "succeeded" | "failed"
  readonly output?: Schema.JsonObject
}

const decodeRun = Schema.decodeUnknownSync(RunId)

/**
 * An `apps.call` channel answered by fakes, without Core or the network. Each call runs its handler at once, so the run
 * ends `succeeded` or `failed` in the first answer. The same key for the same operation version joins the earlier run,
 * as Core's idempotency does. A call to a provider no fake answers fails with `unregistered(provider)`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const simulate = Effect.fnUntraced(function*<E, R>(
  fakes: ReadonlyArray<Fake<R>>,
  unregistered: (provider: string) => E
) {
  const providers = new Map(fakes.map((item) => [item.contract.app, item]))
  const runs = yield* Ref.make<ReadonlyArray<Stored>>([])

  const answer = <A>(stored: Stored, output?: Schema.Decoder<A>): Effect.Effect<Run<A>, SimulationError> => {
    const { target, run, status } = stored
    if (stored.output === undefined) return Effect.succeed({ ...target, run, status })
    if (!output) return Effect.succeed({ ...target, run, status, output: stored.output as A })

    return Schema.decodeUnknownEffect(output)(stored.output).pipe(
      Effect.map((decoded) => ({ ...target, run, status, output: decoded })),
      Effect.mapError(() => new ServiceError({ reason: "Malformed" }))
    )
  }

  const find = Effect.fnUntraced(function*(target: Target & Pick<Run, "run">) {
    const stored = (yield* Ref.get(runs)).find((item) =>
      item.run === target.run && item.target.provider === target.provider && item.target.name === target.name &&
      item.target.version === target.version
    )
    if (!stored) return yield* new ServiceError({ reason: "Missing" })

    return stored
  })

  const caller: Caller<E | SimulationError, R> = {
    call: Effect.fnUntraced(function*(provider, name, version, input, options) {
      const found = providers.get(provider)
      if (!found) return yield* Effect.fail(unregistered(provider))

      const operation = found.contract.operations[name]?.[`v${version}`]
      const handler = found.handlers[name]?.[`v${version}`]
      if (!operation || !handler) return yield* new ServiceError({ reason: "Missing" })
      if (options.contract !== undefined && options.contract !== operation.digest) {
        return yield* new ServiceError({ reason: "Conflict" })
      }

      const target = { provider, name, version }
      const key = provider + "/" + name + "@" + version + " " + options.key
      const earlier = (yield* Ref.get(runs)).find((item) => item.key === key)
      if (earlier && earlier.input !== canonical(input)) return yield* new ServiceError({ reason: "Conflict" })
      if (earlier) return yield* answer(earlier, options.output)

      const decoded = yield* Schema.decodeUnknownEffect(operation.input)(input).pipe(
        Effect.mapError(() => new ServiceError({ reason: "Invalid" }))
      )
      const result = yield* Effect.result(handler(decoded))
      const output = Result.isSuccess(result)
        ? yield* Schema.encodeUnknownEffect(operation.output)(result.success).pipe(
          Effect.mapError(() => new ServiceError({ reason: "Malformed" }))
        )
        : undefined

      const stored = yield* Ref.modify(runs, (current): [Stored, ReadonlyArray<Stored>] => {
        const next: Stored = {
          target,
          key,
          input: canonical(input),
          run: decodeRun("00000000-0000-4000-8000-" + (current.length + 1).toString(16).padStart(12, "0")),
          ...(output === undefined
            ? { status: "failed" }
            : { status: "succeeded", output: output as Schema.JsonObject })
        }

        return [next, [...current, next]]
      })

      return yield* answer(stored, options.output)
    }),
    inspect: (run, output) => Effect.flatMap(find(run), (stored) => answer(stored, output)),
    cancel: (run) => Effect.flatMap(find(run), (stored) => answer(stored))
  }

  return caller
})
