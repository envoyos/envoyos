/**
 * One fresh installation checklist for portable and Dokploy projects.
 * @stability unstable
 * @since 0.0.1
 */
import { Setup } from "@envoyos/protocol/Agent"
import { Config, Console, Effect } from "effect"

import { randomUUID } from "node:crypto"

import { docker, operatorHost } from "./AppOperator.ts"
import { settings } from "./Environment.ts"
import { proveRoutes } from "./RouteProof.ts"

/** @internal */
export function addresses(domain: string, subdomain: boolean) {
  return [
    subdomain ? "home." + domain : domain,
    ...["api", "console", "share", "mcp"].map((name) => name + "." + domain)
  ]
}

/** @internal */
export const setup = Effect.gen(function*() {
  const domain = yield* Config.schema(settings.fields.domain, "OS_DOMAIN")
  const subdomain = yield* Config.Literals(["", "home"], "OS_HOME_SUBDOMAIN").pipe(Config.withDefault(""))
  const method = yield* Config.schema(Setup.fields.method, "OS_INSTALL_METHOD")
  const routing = yield* Config.schema(Setup.fields.routing, "OS_ROUTING").pipe(Config.withDefault("explicit"))
  const hosts = addresses(domain, !!subdomain)
  return { method, routing, hosts } satisfies typeof Setup.Type
})

/** @internal */
export const verifySetup = Effect.fnUntraced(function*(bootstrap: boolean, reopen = false) {
  const { method, routing, hosts } = yield* setup
  const host = yield* operatorHost(
    yield* Config.NonEmptyString("PROJECT"),
    yield* Config.NonEmptyString("OS_DOMAIN"),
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
    const secret = yield* docker(["exec", host.server, "node", "apps/server/dist/Bootstrap.js"]).pipe(
      Effect.mapError(() => "Enrollment unavailable. Check whether the owner is already enrolled.")
    )
    return yield* Console.log(secret)
  }
  if (reopen) {
    yield* docker(["exec", host.server, "node", "apps/server/dist/Bootstrap.js", "--reopen"]).pipe(
      Effect.mapError(() => "Cannot reopen setup. Check owner status and protected setup mode.")
    )
    yield* Console.log("Setup is open for 10 minutes. The first visitor can claim the workspace.")
  }
  yield* Console.log([
    "Verified HTTPS and project ownership for " + names.join(", ") + ".",
    "Open https://" + hosts[0] + "/ to choose a username and password. Save the recovery codes offline.",
    "Keep the encrypted kit off this host. Save the passphrase separately.",
    dokploy ? "docker compose run --rm --no-deps keys kit" : "envoyos kit",
    "Open Console > Overview > Review setup > Setup checklist > Open setup guide. Verify the first backup and restore before relying on it."
  ].join("\n"))
})
