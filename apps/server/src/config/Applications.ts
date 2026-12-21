/**
 * Application registry validation and host isolation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Application, reserved } from "@envoyos/protocol/Application"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"

const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/**
 * Why the application registry was refused. `subject` names the application, host, entry or command at fault.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ApplicationRegistryError extends Schema.TaggedError<ApplicationRegistryError>()(
  "ApplicationRegistryError",
  {
    reason: Schema.Literals([
      "InvalidDomain",
      "Malformed",
      "DuplicatePrefix",
      "DuplicateHost",
      "InvalidHost",
      "WrongScope",
      "DuplicateCommand",
      "UnknownDisabled"
    ]),
    subject: Schema.optional(Schema.String)
  }
) {}

/**
 * Validates host names and reserved prefixes before enabling applications, and returns the enabled ones.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function applications(
  domain: string,
  entries: unknown,
  disabled: ReadonlyArray<string> = []
): Result.Result<ReadonlyArray<Application>, ApplicationRegistryError> {
  const refuse = (reason: ApplicationRegistryError["reason"], subject?: string) =>
    Result.fail(new ApplicationRegistryError(subject === undefined ? { reason } : { reason, subject }))

  if (domain.length > 253 || !domain.split(".").every((part) => label.test(part))) return refuse("InvalidDomain")

  const decoded = Schema.decodeUnknownResult(Schema.Array(Application))(entries)
  if (Result.isFailure(decoded)) return refuse("Malformed")

  const apps = decoded.success
  const ids = new Set<string>(reserved)
  const hosts = new Set([domain, ...reserved.map((id) => id + "." + domain)])
  const commands = new Set<string>()

  for (const app of apps) {
    const { id, host, commands: keys } = app

    if (ids.has(id)) return refuse("DuplicatePrefix", id)
    if (hosts.has(host)) return refuse("DuplicateHost", host)
    if (host.length > 253 || !host.endsWith("." + domain) || !label.test(host.slice(0, -domain.length - 1))) {
      return refuse("InvalidHost", id)
    }

    for (const entry of [...(app.actions ?? []), ...(app.widgets ?? [])]) {
      if (!entry.id.startsWith(id + ".")) return refuse("WrongScope", entry.id)
    }

    for (const key of keys) {
      if (commands.has(key)) return refuse("DuplicateCommand", key)
      commands.add(key)
    }

    ids.add(id)
    hosts.add(host)
  }

  for (const id of disabled) {
    if (!apps.some((app) => app.id === id)) return refuse("UnknownDisabled", id)
  }

  return Result.succeed(apps.filter((app) => !disabled.includes(app.id)))
}
