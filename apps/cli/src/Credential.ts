/**
 * Send device tokens over stdin. Never include them in arguments or context files.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Redacted, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { platform } from "node:os"

const mac = platform() === "darwin"
const keychain = mac ? "/usr/bin/security" : "/usr/bin/secret-tool"
const unavailable = mac
  ? "Unlock your macOS login keychain and try again."
  : "Install secret-tool and unlock the Secret Service keyring for this user."

const execute = Effect.fnUntraced(function*(args: Array<string>, input?: Redacted.Redacted<string>) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const command = ChildProcess.make(keychain, args, {
    stdin: input ? Stream.make(new TextEncoder().encode(Redacted.value(input))) : "ignore",
    stderr: "ignore"
  })

  return yield* Effect.scoped(Effect.gen(function*() {
    const child = yield* spawner.spawn(command)
    const output = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
    const code = yield* child.exitCode

    return { code, output: output.trim() }
  })).pipe(Effect.timeout("30 seconds"), Effect.mapError(() => unavailable))
})

const token = Schema.is(Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/)))

/** @internal */
export const credential = (auth: string) => {
  const attributes = mac ? ["-s", "personal-os", "-a", auth] : ["service", "personal-os", "account", auth]
  const read = Effect.gen(function*() {
    const { code, output } = yield* execute(
      mac
        ? ["find-generic-password", "-w", ...attributes]
        : ["lookup", ...attributes]
    )

    if (code || !token(output)) return yield* Effect.fail("Run personal-os login first. " + unavailable)

    return Redacted.make(output)
  })

  const save = Effect.fnUntraced(function*(value: string) {
    if (!token(value)) return yield* Effect.fail("Invalid device token.")

    // security -i accepts commands on stdin. Both origin and token have restricted alphabets.
    const { code } = mac
      ? yield* execute(["-i"], Redacted.make("add-generic-password -U " + attributes.join(" ") + " -w " + value + "\n"))
      : yield* execute(["store", "--label=Personal OS", ...attributes], Redacted.make(value))

    if (code || Redacted.value(yield* read) !== value) return yield* Effect.fail(unavailable)
  })

  const remove = Effect.gen(function*() {
    const { code } = yield* execute([mac ? "delete-generic-password" : "clear", ...attributes])
    if (code) return yield* Effect.fail("Device revoked. Remove the old personal-os credential from your keyring.")
  })

  return { read, save, remove }
}
