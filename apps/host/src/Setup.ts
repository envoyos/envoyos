/**
 * One fresh installation checklist for portable and Dokploy projects.
 * @stability unstable
 * @since 0.0.1
 */
import { Setup } from "@envoyos/protocol/Agent"
import { Address, hostsFor } from "@envoyos/protocol/Domains"
import { Config, Console, Effect, FileSystem, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { operatorHost } from "./AppOperator.ts"
import { docker } from "./Docker.ts"
import { settings } from "./Environment.ts"
import { HostPrecondition, HostStateInvalid } from "./HostError.ts"
import { domainRecord } from "./Installation.ts"
import { proveRoutes } from "./RouteProof.ts"

/**
 * The host names of a domain.
 * @internal
 */
export function addresses(domain: string, subdomain: boolean) {
  return hostsFor({ domain, subdomain })
}

/**
 * The active domain address.
 * @internal
 */
export const currentAddress = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const invalid = new HostStateInvalid({ message: "The active domain record is unreadable.", file: domainRecord.agent })
  if (yield* fs.exists(domainRecord.agent).pipe(Effect.mapError(() => invalid))) {
    return yield* fs.readFileString(domainRecord.agent).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Address))),
      Effect.mapError(() => invalid)
    )
  }

  const primary = yield* Config.String("OS_PRIMARY_TLS").pipe(Config.withDefault(""))
  return {
    domain: yield* Config.schema(settings.fields.domain, "OS_DOMAIN"),
    subdomain: !!(yield* Config.Literals(["", "home"], "OS_HOME_SUBDOMAIN").pipe(Config.withDefault(""))),
    wildcard: (yield* Config.String("OS_ROUTING").pipe(Config.withDefault("explicit"))) === "wildcard",
    transport: primary ? "managed" as const : "proxy" as const,
    target: "existing"
  } satisfies Address
}).pipe(Effect.catchTag("ConfigError", () =>
  Effect.fail(
    new HostStateInvalid({ message: "The agent environment has no valid OS_DOMAIN, OS_HOME_SUBDOMAIN or OS_ROUTING." })
  )))

/**
 * The install method, routing and hosts of this installation.
 * @internal
 */
export const setup = Effect.gen(function*() {
  const { domain, subdomain, wildcard } = yield* currentAddress
  const method = yield* Config.schema(Setup.fields.method, "OS_INSTALL_METHOD").pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "The agent environment has no valid OS_INSTALL_METHOD." }))
  )
  const routing = wildcard ? "wildcard" : "explicit"
  const hosts = addresses(domain, !!subdomain)
  return { method, routing, hosts } satisfies typeof Setup.Type
})

/**
 * Check that owner setup can run, or reopen it.
 * @internal
 */
export const verifySetup = Effect.fnUntraced(function*(bootstrap: boolean, reopen = false) {
  const { method, routing, hosts } = yield* setup
  const host = yield* operatorHost(
    yield* Config.NonEmptyString("PROJECT").pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "The agent environment has no PROJECT." }))
    ),
    (yield* currentAddress).domain,
    true
  )
  const dokploy = method === "dokploy"
  if (!bootstrap) {
    yield* Console.log("Checking HTTPS for " + hosts.join(", ") + ".")
  }
  const names = routing === "wildcard" ? [...hosts, "check-" + randomUUID() + "." + host.domain] : hosts
  yield* proveRoutes(host, names)
  if (!bootstrap && host.domain === "workspace.localhost") {
    yield* Console.log(yield* docker(["exec", yield* host.https, "cat", "/data/caddy/pki/authorities/local/root.crt"]))
  }
  if (bootstrap) {
    const secret = yield* docker(["exec", host.server, "node", "apps/server/bundle/Bootstrap.js"]).pipe(
      Effect.catchTag("DockerFailed", (error) =>
        Effect.fail(
          error.reason === "Exit"
            ? new HostPrecondition({
              message: "Owner enrollment is unavailable.",
              next: "Check whether the owner is already enrolled."
            })
            : error
        ))
    )
    return yield* Console.log(secret)
  }
  if (reopen) {
    yield* docker(["exec", host.server, "node", "apps/server/bundle/Bootstrap.js", "--reopen"]).pipe(
      Effect.catchTag("DockerFailed", (error) =>
        Effect.fail(
          error.reason === "Exit"
            ? new HostPrecondition({
              message: "Setup could not reopen.",
              next: "Check the owner status and the protected setup mode."
            })
            : error
        ))
    )
    yield* Console.log("Setup is open for 10 minutes. The first visitor can claim the workspace.")
  }
  yield* Console.log([
    "Verified HTTPS and project ownership for " + names.join(", ") + ".",
    "Open https://" + hosts[0] + "/ to choose a username and password. Save the recovery codes offline.",
    "Keep the encrypted kit off this host. Save the passphrase separately.",
    dokploy ? "docker compose run --rm --no-deps keys kit" : "envoyos kit",
    "Setup then asks for storage, AI, Telegram and monitoring. In Console > Backups, back up once and test the recovery before you rely on it."
  ].join("\n"))
})
