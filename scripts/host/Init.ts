/**
 * Gather and validate owner choices before creating installation state.
 * @stability unstable
 * @since 0.0.1
 */
import { registeredProducts } from "@envoyos/protocol/Application"
import { Console, Effect, FileSystem, Option, Schema } from "effect"
import { Command, Flag, Prompt } from "effect/cli"
import { stdin } from "node:process"

import { settings } from "./Environment.ts"
import { initialize } from "./Installation.ts"

declare const __CLI_VERSION__: string
declare const __PUBLISHER_PEM__: string
declare const __DEFAULT_FEED__: string

const version = typeof __CLI_VERSION__ === "string" ? __CLI_VERSION__ : "development"
const channel = Schema.decodeUnknownSync(settings.fields.channel)(version.split(/[-.]/)[3] ?? "stable")
const publisher = typeof __PUBLISHER_PEM__ === "string" ? __PUBLISHER_PEM__ : ""
const channels = typeof __DEFAULT_FEED__ === "string" ? __DEFAULT_FEED__ : ""

/** @internal */
export const init = Command.make(
  "init",
  {
    domain: Flag.String("domain").pipe(Flag.withDescription("Permanent Home hostname"), Flag.withDefault("")),
    name: Flag.String("name").pipe(Flag.withDescription("Workspace display name"), Flag.optional),
    apps: Flag.String("apps").pipe(Flag.withDescription("Comma-separated app IDs. Omit for core only."), Flag.optional),
    port: Flag.Int("port").pipe(Flag.withDescription("Loopback HTTP port (default 8080)"), Flag.optional),
    valkey: Flag.Boolean("valkey").pipe(Flag.withDefault(false), Flag.withDescription("Run a private Valkey instance")),
    feed: Flag.String("feed").pipe(Flag.withDescription("Signed channel directory URL"), Flag.withDefault(channels)),
    key: Flag.String("key").pipe(Flag.withDescription("Trusted Ed25519 public PEM file"), Flag.optional),
    channel: Flag.Literals("channel", settings.fields.channel.literals).pipe(
      Flag.withDefault(channel),
      Flag.withDescription("Update channel (default " + channel + ")")
    ),
    mode: Flag.Literals("mode", settings.fields.mode.literals).pipe(Flag.withDefault("notify" as const)),
    nonInteractive: Flag.Boolean("non-interactive").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Require a domain and never prompt")
    )
  },
  Effect.fnUntraced(function*(options) {
    const fs = yield* FileSystem.FileSystem
    const interactive = !options.nonInteractive && !options.domain && stdin.isTTY
    if (!interactive && !options.domain) return yield* Effect.fail("Supply --domain with the permanent Home hostname.")
    const pem = Option.isSome(options.key) ? yield* fs.readFileString(options.key.value) : publisher
    if (!pem || !options.feed) {
      return yield* Effect.fail("Supply --key <publisher.pem> and --feed <channel-directory-url> for this build.")
    }

    let domain = options.domain.trim().toLowerCase()
    let name = Option.getOrElse(options.name, () => "")
    const ids = Option.getOrElse(options.apps, () => "")
    let apps = ids ? ids.split(",").map((id) => id.trim()) : []
    let valkey = options.valkey
    let port = Option.getOrElse(options.port, () => 8080)

    if (interactive) {
      domain = yield* Prompt.String({
        message: "Permanent Home hostname (for example, home.example.com)",
        validate: (value) =>
          Schema.decodeUnknownEffect(settings.fields.domain)(value.trim().toLowerCase()).pipe(
            Effect.mapError(() => "Enter a hostname without a scheme, port or path.")
          )
      })

      if (Option.isNone(options.name)) {
        name = yield* Prompt.String({ message: "Workspace name (default Workspace)" })
      }

      if (Option.isNone(options.apps) && registeredProducts.length) {
        apps = yield* Prompt.MultiSelect({
          message: "Optional applications (space to toggle, enter to continue)",
          choices: registeredProducts.map(({ id, name }) => ({ title: name, value: id }))
        })
      }

      if (!valkey) valkey = yield* Prompt.Confirm({ message: "Start a private Valkey cache?" })

      if (Option.isNone(options.port)) {
        const choice = yield* Prompt.String({
          message: "Loopback HTTP port (default 8080)",
          validate: (value) =>
            Schema.is(settings.fields.port)(Number(value.trim() || "8080"))
              ? Effect.succeed(value.trim() || "8080")
              : Effect.fail("Enter a port between 1024 and 65535.")
        })
        port = Number(choice)
      }
    }

    yield* initialize({
      domain,
      name: name.trim(),
      apps,
      valkey,
      port,
      pem,
      feed: options.feed,
      mode: options.mode,
      channel: options.channel
    })
    yield* Console.log(
      "Created local configuration for " + domain +
        ". Review .env, then run personal-os config validate and personal-os deploy."
    )
  })
).pipe(Command.withDescription("Set up an empty installation directory. Omit --domain for guided setup."))
