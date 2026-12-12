/**
 * Encrypt private inventories with a public recipient. Only restore jobs need an identity.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Data, Effect, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

/**
 * Keep the underlying command, configuration and input out of error logs.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ArchiveError extends Data.TaggedError("ArchiveError")<{
  readonly step: "encrypt" | "decrypt"
}> {}

const transform = (bytes: Uint8Array, step: "encrypt" | "decrypt") =>
  Effect.scoped(Effect.gen(function*() {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const args = step === "encrypt"
      ? ["--encrypt", "--recipient", yield* Config.String("ENVOYOS_RECOVERY_RECIPIENT")]
      : ["--decrypt", "--identity", yield* Config.String("ENVOYOS_RECOVERY_IDENTITY_FILE")]

    const child = yield* spawner.spawn(ChildProcess.make("age", args, {
      stdin: Stream.succeed(bytes),
      stderr: "ignore"
    }))

    const chunks = yield* Stream.runCollect(child.stdout)

    if ((yield* child.exitCode) !== 0 || !chunks.length) return yield* new ArchiveError({ step })

    return Buffer.concat(chunks)
  })).pipe(Effect.mapError(() => new ArchiveError({ step })))

/**
 * Seal a private document without loading a decryption key.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const encrypt = (bytes: Uint8Array) => transform(bytes, "encrypt")

/**
 * Reject the whole document if authentication fails, including at the last chunk.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const decrypt = (bytes: Uint8Array) => transform(bytes, "decrypt")
