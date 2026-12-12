import { Console, Effect, Schema } from "effect"
import { Command, Flag } from "effect/cli"
import { spawnSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { parseEnv } from "node:util"

const config = ".env.dev.local"

const port = Schema.String.check(Schema.isPattern(/^[1-9][0-9]{3,4}$/))
const secret = Schema.String.check(Schema.isPattern(/^[0-9a-f]{48}$/))
const parseSettings = Schema.decodeUnknownOption(Schema.Struct({
  ENVOYOS_PG_PORT: port,
  ENVOYOS_S3_PORT: port,
  ENVOYOS_VALKEY_PORT: port,
  ENVOYOS_PG_PASSWORD: secret,
  ENVOYOS_S3_SECRET: secret,
  ENVOYOS_VALKEY_PASSWORD: secret
}))

const configure = () => {
  const workspace = createHash("sha256").update(process.cwd()).digest("hex")
  // Each worktree owns its Compose resources, even if two checkouts share a directory name.
  const project = "envoyos-" + workspace.slice(0, 12)
  if (!existsSync(config)) {
    const base = 20000 + (parseInt(workspace.slice(0, 4), 16) % 30000)
    const contents = [
      `ENVOYOS_PG_PORT=${base}`,
      `ENVOYOS_S3_PORT=${base + 1}`,
      `ENVOYOS_VALKEY_PORT=${base + 2}`,
      `ENVOYOS_PG_PASSWORD=${randomBytes(24).toString("hex")}`,
      `ENVOYOS_S3_SECRET=${randomBytes(24).toString("hex")}`,
      `ENVOYOS_VALKEY_PASSWORD=${randomBytes(24).toString("hex")}`
    ]
    writeFileSync(config, contents.join("\n") + "\n", { flag: "wx", mode: 0o600 })
  }
  const settings = parseSettings(parseEnv(readFileSync(config, "utf8")))
  if (settings._tag === "None") throw new Error(`Invalid ports or credentials in ${config}. See docs/development.md.`)
  return { project, settings: settings.value }
}

const compose = (action: "up" | "down", valkey: boolean) =>
  Effect.try({
    try: () => {
      const { project, settings } = configure()
      const args = [
        "compose",
        "-p",
        project,
        "-f",
        "infrastructure/compose.dev.yaml",
        "--env-file",
        "/dev/null",
        ...(action === "down" || valkey ? ["--profile", "valkey"] : []),
        ...(action === "down" ? ["down"] : ["up", "--wait"])
      ]
      const result = spawnSync("docker", args, {
        stdio: "inherit",
        env: { ...process.env, ...settings }
      })
      if (result.error) throw result.error
      if (result.status !== 0) {
        throw new Error(`Docker Compose failed for ${project}. If a port is busy, change its value in ${config}.`)
      }
      return { project, settings }
    },
    catch: (reason) => reason instanceof Error ? reason.message : String(reason)
  }).pipe(
    Effect.flatMap(({ project, settings }) =>
      Console.log(
        action === "down"
          ? `${project} stopped. Volumes preserved.`
          : `${project} ready on 127.0.0.1. PostgreSQL ${settings.ENVOYOS_PG_PORT}, S3 ${settings.ENVOYOS_S3_PORT}` +
            (valkey ? `, Valkey ${settings.ENVOYOS_VALKEY_PORT}` : "")
      )
    )
  )

const stop = Command.make("stop", {}, () => compose("down", false)).pipe(
  Command.withDescription("Stop this checkout's services and preserve volumes")
)

export const dev = Command.make(
  "dev",
  { valkey: Flag.Boolean("valkey").pipe(Flag.withDefault(false)) },
  ({ valkey }) => compose("up", valkey)
).pipe(
  Command.withDescription("Start PostgreSQL and SeaweedFS, optionally with Valkey"),
  Command.withSubcommands([stop])
)
