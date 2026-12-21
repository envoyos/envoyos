/**
 * Paired worker machines and their recent job attempts.
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Schema } from "effect"

/**
 * One paired machine as the server reports it. `capacity` is the approved job slots and `advertised` the slots the
 * worker reports.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Machine = Schema.Struct({
  id: Schema.String,
  app: Schema.String,
  label: Schema.String,
  expires: Schema.NullOr(Schema.Int),
  revoked: Schema.Boolean,
  heartbeat: Schema.NullOr(Schema.Int),
  online: Schema.Boolean,
  advertised: Schema.Int,
  capacity: Schema.Int,
  capabilities: Schema.Array(Schema.String),
  draining: Schema.Boolean
})

/**
 * A decoded machine.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Machine = typeof Machine.Type

/**
 * One job attempt on a machine. `finished` and `outcome` are `null` while it runs.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const MachineAttempt = Schema.Struct({
  run: Schema.String,
  job: Schema.String,
  generation: Schema.Int,
  started: Schema.Int,
  finished: Schema.NullOr(Schema.Int),
  outcome: Schema.NullOr(Schema.String),
  active: Schema.Boolean
})

/**
 * A machine with its latest attempts.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const MachineInspection = Schema.Struct({ ...Machine.fields, attempts: Schema.Array(MachineAttempt) })

/**
 * A decoded machine with its attempts.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MachineInspection = typeof MachineInspection.Type

/**
 * The icons an owner can give a machine. The choice is a browser preference, not server state.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const machineIcons = ["Server", "Desktop", "Laptop", "Cloud", "Compute", "Database", "Storage"] as const

/**
 * A machine icon name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const MachineIcon = Schema.Literals(machineIcons)

/**
 * The owner's display names and icons, keyed by machine ID.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const MachineIdentities = Schema.Record(Schema.String, Schema.Struct({ name: Schema.String, icon: MachineIcon }))

/**
 * A machine with the owner's display name and icon applied.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type NamedMachine = Machine & {
  readonly name: string
  readonly icon: typeof MachineIcon.Type
}

const decodeIcon = Schema.decodeUnknownOption(MachineIcon)

/**
 * The icon a value names, or `Server` when it names none.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function machineIcon(value: unknown): typeof MachineIcon.Type {
  return Option.getOrElse(decodeIcon(value), () => "Server")
}
