/**
 * Gather and validate owner choices before creating installation state.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Option, Redacted, Schema } from "effect"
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
export const initializeCommand = <E = never, R = never>(after?: Effect.Effect<void, E, R>) =>
  Command.make(
    after ? "install" : "init",
    {
      domain: Flag.String("domain").pipe(Flag.withDescription("Permanent installation domain"), Flag.withDefault("")),
      homeSubdomain: Flag.Boolean("home-subdomain").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Keep the apex free and serve Home on home.<domain>")
      ),
      name: Flag.String("name").pipe(Flag.withDescription("Workspace display name"), Flag.optional),
      port: Flag.Int("port").pipe(Flag.withDescription("Loopback HTTP port (default 8080)"), Flag.optional),
      valkey: Flag.Boolean("valkey").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Run a private Valkey instance")
      ),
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
      if (!interactive && !options.domain) return yield* Effect.fail("Supply --domain with the installation domain.")
      const pem = Option.isSome(options.key) ? yield* fs.readFileString(options.key.value) : publisher
      if (!pem || !options.feed) {
        return yield* Effect.fail("Supply --key <publisher.pem> and --feed <channel-directory-url> for this build.")
      }

      let domain = options.domain.trim().toLowerCase()
      let name = Option.getOrElse(options.name, () => "")
      let valkey = options.valkey
      let port = Option.getOrElse(options.port, () => 8080)

      let backup = Redacted.make("")
      let homeSubdomain = options.homeSubdomain

      if (interactive) {
        domain = yield* Prompt.String({
          message: "Permanent installation domain (for example, example.com)",
          validate: (value) =>
            Schema.decodeUnknownEffect(settings.fields.domain)(value.trim().toLowerCase()).pipe(
              Effect.mapError(() => "Enter a hostname without a scheme, port or path.")
            )
        })

        if (!homeSubdomain) {
          homeSubdomain = yield* Prompt.Confirm({
            message: "Use home." + domain + " and leave the apex free?",
            initial: false
          })
        }
        if (
          yield* Prompt.Confirm({
            message: "Store encrypted backups in S3 or R2? Choose No for local backups.",
            initial: false
          })
        ) {
          const endpoint = yield* Prompt.String({ message: "S3 API origin (https://…)" })
          const bucket = yield* Prompt.String({ message: "Dedicated backup bucket" })
          const access = yield* Prompt.Hidden({ message: "Backup access key ID" })
          const secret = yield* Prompt.Hidden({ message: "Backup secret access key" })
          const origin = URL.parse(endpoint)
          if (
            !origin || origin.protocol !== "https:" || origin.origin !== endpoint || !/^[a-z0-9.-]+$/.test(bucket) ||
            ![access, secret].every((value) => /^[a-zA-Z0-9+/=._~-]+$/.test(Redacted.value(value)))
          ) {
            return yield* Effect.fail("Invalid backup origin, bucket or credentials.")
          }
          backup = Redacted.make([
            "BACKUP_ENDPOINT=" + endpoint,
            "BACKUP_BUCKET=" + bucket,
            "BACKUP_ACCESS_KEY_ID=" + Redacted.value(access),
            "BACKUP_SECRET_ACCESS_KEY=" + Redacted.value(secret),
            ""
          ].join("\n"))
        }
        if (Option.isNone(options.name)) {
          name = yield* Prompt.String({ message: "Workspace name (default Workspace)" })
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
        homeSubdomain,
        backup,
        domain,
        name: name.trim(),
        valkey,
        port,
        pem,
        feed: options.feed,
        mode: options.mode,
        channel: options.channel
      })
      if (after) {
        yield* after
        return yield* Console.log(
          "Route HTTPS to 127.0.0.1:" + port + ". Run envoyos bootstrap privately, then open https://" +
            (homeSubdomain ? "home." : "") + domain +
            "/auth and register a passkey. Save a recovery kit with envoyos kit. Review Backups in Console."
        )
      }
      yield* Console.log(
        "Created local configuration for " + domain +
          ". Review .env, then run envoyos config validate and envoyos deploy."
      )
    })
  ).pipe(Command.withDescription(
    after
      ? "Initialize and deploy a fresh signed installation"
      : "Set up an empty installation directory. Omit --domain for guided setup."
  ))
