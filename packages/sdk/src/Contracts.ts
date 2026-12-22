/**
 * Typed clients for the operations another application provides. `envoyos app contract` generates a `Contract` from
 * the provider's signed release, with Effect schemas for each operation version's input and output and the digest
 * Core compares. `client` binds that contract to an `apps.call` channel, so a caller encodes a typed input and gets
 * back a decoded output.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import type { RunId } from "./Identifiers.ts"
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
 * anything is sent.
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
        Effect.mapError(() => new ServiceError({ reason: "Invalid" })),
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
