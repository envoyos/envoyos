/**
 * Locate the Compose deployment an application operation targets and send requests to its server's operator.
 * @stability unstable
 * @since 0.0.1
 */
import { OperatorFailure } from "@envoyos/protocol/Operator"
import { Effect, Schema } from "effect"

import { composeService, docker } from "./Docker.ts"
import { settings } from "./Environment.ts"
import { type DockerFailed, HostPrecondition, HostStateInvalid, HostUsage, OperatorRefused } from "./HostError.ts"
import { installation } from "./Installation.ts"

const conflicts: Record<string, string> = {
  Restoring: "A restore holds this app. Wait for it to finish.",
  Reinstall: "This installation ID was used before. Review a new plan.",
  Publisher: "The release is signed by a different publisher than the installed app.",
  Disabled: "The app is disabled. Enable it in Console first.",
  Profile: "The release switches between the static and server profiles. Remove the app first.",
  Schema: "The release's database schema range does not overlap the installed one.",
  Origin: "Another app holds this address. Choose another hostname.",
  Changed: "The plan or the installation changed. Review a new plan."
}

const codes: Record<string, string> = {
  Invalid: "Core refused the request as invalid.",
  Forbidden: "Only the owner on this host may change apps.",
  FreshSignInRequired: "Sign in again in Console, then retry.",
  Missing: "Complete the owner setup in Console first.",
  Unauthorized: "The deployment token no longer matches. Review a new plan.",
  Conflict: "The app changed or is busy. Review a new plan.",
  TooLarge: "The request is too large for the operator.",
  Malformed: "The operator could not read the request. Update the host and the installation together.",
  Failed: "Core failed the request. Check the server logs in Console."
}

/**
 * The owner-facing sentence for an operator refusal: the conflict reason when there is one, then Core's detail, then
 * the rejected field.
 * @internal
 */
export const refusalMessage = (failure: OperatorFailure["error"]): string => {
  const known = (failure.code === "Conflict" && failure.reason !== undefined && conflicts[failure.reason]) ||
    codes[failure.code] || "Core refused the request (" + failure.code + ")."

  return [
    known,
    failure.detail,
    failure.field === undefined ? undefined : "Check " + failure.field + "."
  ].filter((part) => part !== undefined).join(" ")
}

const refused = (error: DockerFailed) => {
  if (error.reason !== "Exit" || error.output === undefined) return Effect.fail(error)

  return Schema.decodeUnknownEffect(Schema.fromJsonString(OperatorFailure))(error.output.split("\n").at(-1)).pipe(
    Effect.matchEffect({
      onFailure: () => Effect.fail(error),
      onSuccess: ({ error: failure }) =>
        Effect.fail(new OperatorRefused({ ...failure, message: refusalMessage(failure) }))
    })
  )
}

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
        { input: JSON.stringify(body) + "\n", timeout: "2 minutes", keepOutput: true }
      ).pipe(Effect.catchTag("DockerFailed", refused))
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
