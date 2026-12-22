/**
 * Gather and validate owner choices before creating installation state.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Option, Redacted, Schema } from "effect"
import { Command, Flag, Prompt } from "effect/cli"
import { stdin } from "node:process"

import { settings } from "./Environment.ts"
import { type HostError, HostPrecondition, HostStateInvalid, HostUsage } from "./HostError.ts"
import { initialize } from "./Installation.ts"
import { channelOf } from "./Manifest.ts"
import { addresses } from "./Setup.ts"

declare const __CLI_VERSION__: string
declare const __PUBLISHER_PEM__: string
declare const __DEFAULT_FEED__: string

/**
 * The update channel of this build, or `stable` for a development or unpublished prerelease build.
 * @internal
 */
export const defaultChannel = () =>
  Option.getOrElse(channelOf(typeof __CLI_VERSION__ === "string" ? __CLI_VERSION__ : ""), () => "stable" as const)

const publisher = typeof __PUBLISHER_PEM__ === "string" ? __PUBLISHER_PEM__ : ""
const channels = typeof __DEFAULT_FEED__ === "string" ? __DEFAULT_FEED__ : ""

/**
 * The command that writes a new installation's environment, then runs the optional next step.
 * @internal
 */
export const initializeCommand = <E extends HostError = never, R = never>(after?: Effect.Effect<void, E, R>) =>
  Command.make(
    after ? "install" : "init",
    {
      domain: Flag.String("domain").pipe(Flag.withDescription("Permanent installation domain"), Flag.withDefault("")),
      homeSubdomain: Flag.Boolean("home-subdomain").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Keep the apex free and serve Home on home.<domain>")
      ),
      routing: Flag.Literals("routing", ["explicit", "wildcard"]).pipe(
        Flag.optional,
        Flag.withDescription("Verify exact HTTPS routes or also check a wildcard you control")
      ),
      https: Flag.Boolean("https").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Serve the workspace with automatic public certificates on TCP 80 and 443")
      ),
      httpsApps: Flag.String("https-apps").pipe(
        Flag.withDefault(""),
        Flag.withDescription("Comma-separated app labels to include in managed HTTPS")
      ),
      browserSetup: Flag.Boolean("browser-setup").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Let the first visitor create the owner account without private proof")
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
        Flag.optional,
        Flag.withDescription("Update channel (default: the channel of this build, or stable)")
      ),
      mode: Flag.Literals("mode", settings.fields.mode.literals).pipe(Flag.withDefault("notify" as const)),
      nonInteractive: Flag.Boolean("non-interactive").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Require a domain and never prompt")
      )
    },
    Effect.fnUntraced(
      function*(options) {
        const fs = yield* FileSystem.FileSystem
        const interactive = !options.nonInteractive && !options.domain && stdin.isTTY
        if (!interactive && !options.domain) {
          return yield* new HostUsage({ message: "Supply --domain with the installation domain." })
        }
        const pem = yield* Option.match(options.key, {
          onNone: () => Effect.succeed(publisher),
          onSome: (file) =>
            fs.readFileString(file).pipe(
              Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the publisher key file.", file }))
            )
        })
        if (!pem || !options.feed) {
          return yield* new HostUsage({
            message: "Supply --key <publisher.pem> and --feed <channel-directory-url> for this build."
          })
        }

        let domain = options.domain.trim().toLowerCase()
        const name = Option.getOrElse(options.name, () => "")
        let valkey = options.valkey
        let port = Option.getOrElse(options.port, () => 8080)

        let routing = Option.getOrElse(options.routing, () => "explicit" as const)
        let storage = Redacted.make("")
        let backup = Redacted.make("")
        let homeSubdomain = options.homeSubdomain

        if (interactive) {
          domain = yield* Prompt.String({
            message: "Permanent installation domain (for example, example.com)",
            // Prompt shows a validator's failure as the hint under the input, so it must be a plain string.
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
            !options.https && Option.isNone(options.routing) && (yield* Prompt.Confirm({
              message: "Route every subdomain to EnvoyOS? Choose No for individual hostnames on a shared domain.",
              initial: false
            }))
          ) routing = "wildcard"

          if (
            yield* Prompt.Confirm({
              message: "Set up an R2 bucket for app files now? Choose No to configure storage later in Console.",
              initial: false
            })
          ) {
            const endpoint = yield* Prompt.String({ message: "R2 origin (https://<account>.r2.cloudflarestorage.com)" })
            const bucket = yield* Prompt.String({ message: "Private application bucket" })
            const access = yield* Prompt.Hidden({ message: "R2 access key ID" })
            const secret = yield* Prompt.Hidden({ message: "R2 secret access key" })
            if (
              !/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(endpoint) ||
              !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
              ![access, secret].every((value) => /^[a-zA-Z0-9+/=._~-]+$/.test(Redacted.value(value)))
            ) {
              return yield* new HostUsage({ message: "Check the R2 origin, private bucket and credentials." })
            }
            const reader = []
            if (
              yield* Prompt.Confirm({
                message: "Include app files in backups using a separate read-only R2 key?",
                initial: true
              })
            ) {
              const id = yield* Prompt.Hidden({ message: "Read-only R2 access key ID" })
              const key = yield* Prompt.Hidden({ message: "Read-only R2 secret access key" })
              if (
                ![id, key].every((value) => /^[a-zA-Z0-9+/=._~-]+$/.test(Redacted.value(value))) ||
                Redacted.value(id) === Redacted.value(access)
              ) {
                return yield* new HostUsage({ message: "Supply a separate R2 key with read and list access." })
              }
              reader.push(
                "BACKUP_OBJECT_ENDPOINT=" + endpoint,
                "BACKUP_OBJECT_BUCKET=" + bucket,
                "BACKUP_OBJECT_ACCESS_KEY_ID=" + Redacted.value(id),
                "BACKUP_OBJECT_SECRET_ACCESS_KEY=" + Redacted.value(key)
              )
            } else {
              yield* Console.log("Backups will report incomplete files until you configure the backup reader.")
            }
            storage = Redacted.make([
              "STORAGE_PROVIDER=r2",
              "STORAGE_ENDPOINT=" + endpoint,
              "STORAGE_BUCKET=" + bucket,
              "STORAGE_ACCESS_KEY_ID=" + Redacted.value(access),
              "STORAGE_SECRET_ACCESS_KEY=" + Redacted.value(secret),
              ...reader,
              ""
            ].join("\n"))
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
              return yield* new HostUsage({ message: "Check the backup origin, bucket and credentials." })
            }
            backup = Redacted.make([
              "BACKUP_ENDPOINT=" + endpoint,
              "BACKUP_BUCKET=" + bucket,
              "BACKUP_ACCESS_KEY_ID=" + Redacted.value(access),
              "BACKUP_SECRET_ACCESS_KEY=" + Redacted.value(secret),
              ""
            ].join("\n"))
          }
          if (!valkey) valkey = yield* Prompt.Confirm({ message: "Start a private Valkey cache?" })

          if (Option.isNone(options.port)) {
            const choice = yield* Prompt.String({
              message: "Loopback HTTP port (default 8080)",
              // Prompt shows a validator's failure as the hint under the input, so it must be a plain string.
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
          routing,
          storage,
          backup,
          domain,
          name: name.trim(),
          browserSetup: options.browserSetup,
          https: options.https,
          httpsApps: options.httpsApps,
          valkey,
          port,
          pem,
          feed: options.feed,
          mode: options.mode,
          channel: Option.getOrElse(options.channel, defaultChannel)
        })
        yield* Console.log(
          domain === "workspace.localhost"
            ? "Private HTTPS listens on 127.0.0.1:443. Run envoyos setup to obtain the public certificate."
            : options.https
            ? "Allow TCP 80 and 443. Managed HTTPS will request certificates for the configured hosts."
            : "Route HTTPS for " + addresses(domain, homeSubdomain).join(", ") +
              " to 127.0.0.1:" + port + ". " + (routing === "wildcard"
                ? "Also route *." + domain + ". An apex needs its own record."
                : "Add each app hostname separately.")
        )
        if (after) {
          if (options.browserSetup) {
            yield* Console.log("The first visitor to complete setup within 10 minutes of startup becomes the owner.")
          }
          yield* after.pipe(
            Effect.catch((error) =>
              Console.error(error.message).pipe(
                Effect.andThen(
                  new HostPrecondition({
                    message: "The installation is configured, but its first deploy failed.",
                    next: "Fix the problem above, then run envoyos deploy."
                  })
                )
              )
            )
          )
          return yield* Console.log(
            "Run envoyos setup to verify DNS and HTTPS. Save a recovery kit with envoyos kit. Review Backups in Console."
          )
        }
        yield* Console.log(
          "Created local configuration for " + domain +
            ". Review .env, then run envoyos config validate and envoyos deploy."
        )
      },
      // The owner cancelled a prompt. Stop without printing a failure.
      Effect.catchTag("QuitError", () => Effect.interrupt)
    )
  ).pipe(Command.withDescription(
    after
      ? "Initialize and deploy a fresh signed installation"
      : "Set up an empty installation directory. Omit --domain for guided setup."
  ))
