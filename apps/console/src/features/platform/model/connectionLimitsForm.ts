/**
 * The resource limits form of one managed app.
 * @stability unstable
 * @since 0.0.1
 */
import { ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"
import { Schema, SchemaGetter } from "effect"

const number = (message: string) =>
  Schema.String.check(Schema.makeFilter((text) => text.trim() !== "" && Number.isFinite(Number(text)) || message))

/**
 * What the inputs hold: each limit as text.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ConnectionLimitsValues = Schema.Struct({
  cpu: number("Enter 0.25 to 32 CPU cores in steps of 0.25."),
  memoryMiB: number("Enter 128 to 65,536 MiB."),
  connections: number("Enter 1 to 64 connections.")
})

/**
 * The form values of the limits an app has now.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function connectionLimitsValues(limits: typeof ResourceLimits.Type): typeof ConnectionLimitsValues.Type {
  return { cpu: String(limits.cpu), memoryMiB: String(limits.memoryMiB), connections: String(limits.connections) }
}

/**
 * Decode the form to the limits the host applies. `minimum` is the fewest connections this app version needs.
 * `allowance` is how many connections the app may hold without taking capacity from another app, so a raise beyond
 * it fails on `connections` with the shortfall.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { connectionLimitsForm } from "./features/platform/model/connectionLimitsForm.ts"
 *
 * const form = connectionLimitsForm({ minimum: 1, allowance: 4, current: { cpu: 1, memoryMiB: 512, connections: 2 } })
 * Schema.decodeSync(form)({ cpu: "1", memoryMiB: "512", connections: "3" }) // { cpu: 1, memoryMiB: 512, connections: 3 }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const connectionLimitsForm = ({ minimum, allowance, current }: {
  readonly minimum: number
  readonly allowance: number
  readonly current: typeof ResourceLimits.Type
}) =>
  ConnectionLimitsValues.check(Schema.makeFilter(({ connections: text }) => {
    const connections = Number(text)

    if (connections < minimum) {
      return { path: ["connections"], issue: "This version requires at least " + minimum + " connections." }
    }

    const shortfall = connections - allowance

    return connections <= current.connections || shortfall <= 0 || {
      path: ["connections"],
      issue: "This limit exceeds the available capacity by " + shortfall +
        (shortfall === 1 ? " connection" : " connections") +
        ". Lower another app’s limit or request fewer connections."
    }
  })).pipe(
    Schema.decodeTo(ResourceLimits, {
      decode: SchemaGetter.transform((values) => ({
        cpu: Number(values.cpu),
        memoryMiB: Number(values.memoryMiB),
        connections: Number(values.connections)
      })),
      encode: SchemaGetter.transform(connectionLimitsValues)
    })
  )
