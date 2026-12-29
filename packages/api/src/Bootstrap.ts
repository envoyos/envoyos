/**
 * Startup state for Home and Console, kept apart from the endpoint contracts so the first download carries only
 * this schema.
 * @stability unstable
 * @since 0.0.1
 */
import { bootstrapSchema } from "@envoyos/sdk/Session"
import { Schema, Struct } from "effect"

/**
 * A snapshot of recent activity for the owner. Counts stop at the most recent 12 inbox items.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SystemBootstrap = Schema.Struct({
  ...Struct.omit(
    bootstrapSchema(Schema.Struct({
      sampledAt: Schema.Int,
      latestAt: Schema.NullOr(Schema.Int),
      recent: Schema.Int,
      unread: Schema.Int
    })).fields,
    ["installation"]
  ),
  // Home and Console are not installations. The bootstrap names the platform API origin instead.
  origin: Schema.NonEmptyString,
  // The owner's clock choice from Home's preferences. Console has no preference store of its own for it.
  format: Schema.Struct({ hourCycle: Schema.Literals(["h23", "h12"]) }),
  guestApps: Schema.optionalKey(Schema.Array(Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    href: Schema.String,
    tester: Schema.Boolean,
    expires: Schema.NullOr(Schema.Int)
  }))),
  // Present while the owner is in the first-run setup, so Home opens it instead of the desktop.
  setup: Schema.optionalKey(Schema.Literal(true)),
  // The Console shell's first reads. The signed-in Console decodes them with `ConsoleShell` from `Overview.ts`,
  // which keeps the application and installation schemas out of this first download.
  shell: Schema.optionalKey(Schema.Unknown),
  // The owner's Home summary, so the desktop opens with its apps and icons. Home decodes it with `HomeSummary`.
  desktop: Schema.optionalKey(Schema.Unknown)
})

/**
 * Verified startup state for Home and Console.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SystemBootstrap = typeof SystemBootstrap.Type
