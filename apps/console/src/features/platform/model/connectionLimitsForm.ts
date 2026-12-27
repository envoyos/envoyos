/**
 * The resource limits form of one managed app.
 * @stability unstable
 * @since 0.0.1
 */
import { ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"
import { Schema } from "effect"

const { cpu, memoryMiB, connections } = ResourceLimits.fields

const limit = (field: Schema.Codec<number>, message: string) =>
  Schema.NullOr(Schema.Number).check(Schema.makeFilter((value) => Schema.is(field)(value) || message))

/**
 * The limits form. `minimum` is the fewest connections this app version needs. `allowance` is how many connections the
 * app may hold without taking capacity from another app, so a raise beyond it fails on `connections` and names the
 * highest limit the server can give. An empty input is `null` and fails.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const connectionLimitsForm = ({ minimum, allowance, current }: {
  readonly minimum: number
  readonly allowance: number
  readonly current: typeof ResourceLimits.Type
}) =>
  Schema.Struct({
    cpu: limit(cpu, "Enter 0.25 to 32 CPU cores in steps of 0.25."),
    memoryMiB: limit(memoryMiB, "Enter 128 to 65,536 MB."),
    connections: limit(connections, "Enter 1 to 64 connections.").check(
      Schema.makeFilter((value) => {
        const wanted = value ?? 0
        if (wanted < minimum) return "This version needs at least " + minimum + " connections."

        return wanted <= current.connections || wanted <= allowance ||
          "Your server can give this app at most " + allowance + "."
      })
    )
  })
