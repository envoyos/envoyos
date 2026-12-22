/**
 * The cache has no published ports or durable data. Only a generated ACL hash reaches Docker.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, Schedule } from "effect"

import { docker } from "./Docker.ts"
import { DockerFailed, HostStateInvalid } from "./HostError.ts"

// The host passes the signed release's pin to the agent, as it does for the Core images.
const image = Config.NonEmptyString("VALKEY_IMAGE").pipe(
  Effect.mapError(() => new HostStateInvalid({ message: "The agent lacks the signed VALKEY_IMAGE pin." }))
)

const networkState = Effect.fnUntraced(function*(project: string) {
  const name = project + "_managed_cache"
  const label = "com.envoyos.cache=" + project
  const network = yield* docker(["network", "ls", "--filter", "label=" + label, "--format", "{{.Name}}"])
  if (network && network !== name) {
    return yield* new HostStateInvalid({ message: "Another network carries the private cache label " + label + "." })
  }
  const container = yield* docker(["ps", "-a", "--filter", "label=" + label, "--format", "{{.Names}}"])
  if (container && container !== name) {
    return yield* new HostStateInvalid({ message: "Another container carries the private cache label " + label + "." })
  }
  return { name, label, network, container }
})

const attached = Effect.fnUntraced(function*(server: string, name: string) {
  const networks = yield* docker([
    "inspect",
    "--format",
    "{{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}",
    server
  ])
  return networks.split(" ").includes(name)
})

/**
 * Start the private cache on its internal network and attach the server.
 * @internal
 */
export const provisionCache = Effect.fnUntraced(function*(project: string, server: string, fingerprint: string) {
  const { name, label, network, container } = yield* networkState(project)
  if (!network) yield* docker(["network", "create", "--internal", "--label", label, name])
  if ((yield* docker(["network", "inspect", "--format", "{{.Internal}}", name])) !== "true") {
    return yield* new HostStateInvalid({ message: "Expected an internal network for the private cache " + name + "." })
  }
  if (!container) {
    yield* docker([
      "run",
      "--detach",
      "--name",
      name,
      "--label",
      label,
      "--network",
      name,
      "--network-alias",
      "envoyos-cache",
      "--restart",
      "unless-stopped",
      "--memory",
      "128m",
      "--cpus",
      "0.5",
      "--pids-limit",
      "96",
      "--read-only",
      "--tmpfs",
      "/data:size=1m",
      "--cap-drop",
      "ALL",
      "--security-opt",
      "no-new-privileges",
      "--user",
      "999:999",
      "--log-opt",
      "max-size=1m",
      "--log-opt",
      "max-file=2",
      "--entrypoint",
      "sh",
      yield* image,
      "-ec",
      "exec valkey-server - --maxmemory 64mb --maxmemory-policy allkeys-lru --save \"\" --appendonly no <<EOF\n" +
      "user default reset on #" + fingerprint + " ~* &* +@read +@write +@connection +@pubsub +@scripting\nEOF"
    ], { timeout: "60 seconds" })
  } else if ((yield* docker(["inspect", "--format", "{{.State.Running}}", name])) !== "true") {
    yield* docker(["start", name])
  }
  if (!(yield* attached(server, name))) yield* docker(["network", "connect", name, server])
})

/**
 * Check that the server reaches the private cache.
 * @internal
 */
export const verifyCache = Effect.fnUntraced(function*(server: string) {
  yield* docker(["exec", server, "node", "apps/server/bundle/ProviderProbe.js", "cache"]).pipe(
    Effect.retry({ schedule: Schedule.spaced("500 millis"), times: 3 }),
    Effect.timeoutOrElse({
      duration: "15 seconds",
      orElse: () =>
        Effect.fail(
          new DockerFailed({ message: "The private cache probe timed out.", command: "exec", reason: "Timeout" })
        )
    })
  )
})

/**
 * Remove the private cache container and its network.
 * @internal
 */
export const removeCache = Effect.fnUntraced(function*(project: string, server: string) {
  const { name, container, network } = yield* networkState(project)
  if (container) yield* docker(["rm", "-f", "-v", name])
  if (network) {
    if (yield* attached(server, name)) yield* docker(["network", "disconnect", name, server])
    yield* docker(["network", "rm", name])
  }
})
