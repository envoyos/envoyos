/**
 * Operator commands for preparing and switching static site releases.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Console, Effect } from "effect"
import { Command, Flag } from "effect/cli"

import { activate, stage } from "./Site.ts"

const target = {
  root: Flag.String("root").pipe(Flag.withDescription("Directory shared with Caddy")),
  revision: Flag.String("revision").pipe(Flag.withDescription("Immutable frontend and backend revision"))
}

const prepare = Command.make(
  "stage",
  {
    ...target,
    image: Flag.String("image").pipe(Flag.withDescription("Backend image digest including sha256:")),
    domain: Flag.String("domain").pipe(
      Flag.withFallbackConfig(Config.String("ENVOYOS_DOMAIN").pipe(Config.withDefault("envoyos.localhost")))
    ),
    disabled: Flag.String("disabled").pipe(
      Flag.withFallbackConfig(Config.String("ENVOYOS_DISABLED").pipe(Config.withDefault("")))
    )
  },
  ({ root, revision, image, domain, disabled }) =>
    stage(root, { revision, image, domain, disabled: disabled.split(",").filter(Boolean) }).pipe(
      Effect.flatMap((manifest) => Console.log("Staged", manifest.revision, manifest.image))
    )
).pipe(Command.withDescription("Validate and stage static builds without switching traffic"))

const switchTo = Command.make(
  "activate",
  target,
  ({ root, revision }) =>
    activate(root, revision).pipe(
      Effect.flatMap((manifest) => Console.log("Active", manifest.revision, manifest.image))
    )
).pipe(Command.withDescription("Verify a staged release and switch the active frontend tree"))

/**
 * Stages a release or activates any verified revision, including a previous one.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const release = Command.make("release").pipe(
  Command.withDescription("Stage, activate or restore a static release"),
  Command.withSubcommands([prepare, switchTo])
)
