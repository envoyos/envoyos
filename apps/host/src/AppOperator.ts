/**
 * Locate the Compose deployment an application operation targets and send requests to its server's operator.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { composeService, docker } from "./Docker.ts"
import { settings } from "./Environment.ts"
import { HostPrecondition, HostStateInvalid, HostUsage } from "./HostError.ts"
import { installation } from "./Installation.ts"

/**
 * Resolve the operator host for a project and domain, or for the current installation.
 * @internal
 */
export const operatorHost = Effect.fn("Applications.operatorHost")(
  function*(project: string, domain: string, managed = false) {
    if (!project && !domain) {
      const host = yield* installation
      if (!host.state) {
        return yield* new HostPrecondition({
          message: "Deploy the host before installing applications.",
          next: "Run envoyos deploy."
        })
      }
      project = host.config.project
      domain = host.address?.domain ?? host.config.domain
    }
    if (!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(project) || !Schema.is(settings.fields.domain)(domain)) {
      return yield* new HostUsage({ message: "Supply both --project and --domain for an external Compose deployment." })
    }
    const service = Effect.fnUntraced(function*(name: string) {
      const id = yield* composeService(project, name)
      if (!/^[a-f0-9]{64}$/.test(id)) {
        return yield* new HostPrecondition({
          message: "Expected one running " + name + " in " + project + ".",
          next: "Run envoyos start."
        })
      }
      return id
    })
    const server = yield* service("server")
    const request = Effect.fnUntraced(function*(body: object) {
      const output = yield* docker(
        ["exec", "-i", server, "node", "apps/server/bundle/Operator.js", "applications"],
        { input: JSON.stringify(body) + "\n", timeout: "2 minutes" }
      )
      return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(output.split("\n").at(-1)).pipe(
        Effect.mapError(() => new HostStateInvalid({ message: "Unexpected application operator response." }))
      )
    })
    return {
      issuer: "https://api." + domain,
      server,
      project,
      domain,
      request,
      managed,
      edge: service("edge"),
      https: service("https"),
      backup: service("backup"),
      postgres: service("postgres")
    }
  }
)

/**
 * The resolved operator host.
 * @internal
 */
export type OperatorHost = Effect.Success<ReturnType<typeof operatorHost>>
