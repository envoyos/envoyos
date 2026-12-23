/**
 * The versioned application manifest shared by the CLI, applications and host, with the declarations it embeds.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import { Digest } from "effect/crypto"

import { Template } from "./Agents.ts"
import { canonical } from "./Canonical.ts"
import { capability } from "./Capability.ts"
import { Requirement } from "./Connections.ts"
import { Desktop } from "./Desktop.ts"
import { Devices } from "./Devices.ts"
import { Topics } from "./Events.ts"
import { applicationId, displayName, modelName } from "./Identifiers.ts"
import { Handlers } from "./Intents.ts"
import { accepts, violation } from "./internal/operationRules.ts"
import { Declarations } from "./Jobs.ts"
import { Mcp } from "./Mcp.ts"
import { Categories } from "./Notifications.ts"
import { current, Provides, Uses } from "./Operations.ts"
import { resolveProtocol } from "./References.ts"
import { resourceName } from "./Resource.ts"
import { Commands } from "./Telegram.ts"

/**
 * Panels use only the selected app's sampled operations. Console owns all queries.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Dashboard = Schema.Array(Schema.Struct({
  name: displayName,
  display: Schema.Literals(["counter", "chart"]),
  metric: Schema.Literals(["traces", "failures", "p50", "p95", "logs", "warnings", "errors"]),
  operation: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(256)))
})).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(12),
  Schema.makeFilter((items) =>
    new Set(items.map((item) => item.name)).size === items.length || "Duplicate dashboard panel"
  )
)

const names = Schema.Array(capability)

/**
 * An application-owned environment field. Managed installs derive extension origins
 * from the signed Chromium ID and create generated secrets once per installation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Setting = Schema.Struct({
  key: Schema.String.check(Schema.isPattern(/^[A-Z][A-Z0-9_]{1,63}$/)),
  label: displayName,
  kind: Schema.Literals(["text", "secret", "url", "boolean", "number", "select", "extension-origin", "duration"]),
  required: Schema.Boolean,
  extensionId: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[a-p]{32}$/))),
  generated: Schema.optionalKey(Schema.Literal(true)),
  choices: Schema.optionalKey(Schema.Array(displayName).check(Schema.isMinLength(1), Schema.isMaxLength(32)))
})

const connections = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 64 }))
const reserved = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 63 }))

/** Signed runtime pool requirements. Leave at least one connection for foreground requests.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DatabaseProfile = Schema.Struct({
  minimum: connections,
  recommended: connections,
  listeners: reserved,
  workflows: reserved,
  requiresIssuer: Schema.Boolean
}).check(
  Schema.makeFilter((p) =>
    p.minimum <= p.recommended && p.listeners + p.workflows < p.minimum ||
    "Invalid database reservations or recommendation"
  )
)

/**
 * Infrastructure required by an installation, independent of its user interface.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Profile = Schema.Literals(["static", "data", "background"])

const icon = Schema.String.check(Schema.isPattern(/^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/))

const declarations = (entries: ReadonlyArray<{ readonly name: string }> | undefined, path: ReadonlyArray<string>) => {
  const index = entries?.findIndex((item, at) => entries.findIndex((other) => other.name === item.name) !== at) ?? -1

  return index < 0 ? undefined : at([...path, index], "Declare " + entries![index].name + " once")
}

const at = (path: ReadonlyArray<PropertyKey>, issue: string): Schema.FilterIssue => ({ path, issue })

// A share or capture handler's job receives an Intents.Delivery, and every part of one but these is optional.
const sampleDelivery = (action: string) => ({ intent: "00000000-0000-4000-8000-000000000000", action, source: "home" })

const fields = {
  format: Schema.Literal(1),
  id: applicationId,
  profile: Profile,
  outbound: Schema.optionalKey(
    Schema.Array(Schema.String.check(
      Schema.isMaxLength(255),
      Schema.makeFilter((value) => {
        const url = URL.parse(value)
        return url?.protocol === "https:" && url.origin === value
      })
    )).check(Schema.isMaxLength(32))
  ),
  name: displayName,
  description: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
  version: Schema.String.check(
    Schema.isPattern(/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}(?:-[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?$/)
  ),
  icon: Schema.optionalKey(icon),
  surfaces: Schema.optionalKey(Schema.Array(Schema.Literals(["web", "worker", "api"]))),
  desktop: Schema.optionalKey(Desktop),
  dashboard: Schema.optionalKey(Dashboard),
  settings: Schema.optionalKey(Schema.Array(Setting).check(Schema.isMaxLength(32))),
  // `resolve` opts a kind into reference resolution through `/envoyos/resolve`, and names the protocol version it
  // speaks. `icon` is a path like the app icon.
  resources: Schema.optionalKey(
    Schema.Array(Schema.Struct({
      name: resourceName,
      label: displayName,
      resolve: Schema.optionalKey(Schema.Literal(resolveProtocol)),
      icon: Schema.optionalKey(icon)
    }))
  ),
  connections: Schema.optionalKey(Schema.Array(Requirement).check(Schema.isMinLength(1), Schema.isMaxLength(32))),
  jobs: Schema.optionalKey(Declarations),
  events: Schema.optionalKey(Topics),
  provides: Schema.optionalKey(Provides),
  uses: Schema.optionalKey(Uses),
  handles: Schema.optionalKey(Handlers),
  devices: Schema.optionalKey(Devices),
  agents: Schema.optionalKey(Schema.Array(Template).check(Schema.isMinLength(1), Schema.isMaxLength(16))),
  mcp: Schema.optionalKey(Mcp),
  notifications: Schema.optionalKey(Categories),
  telegram: Schema.optionalKey(Commands),
  intelligence: Schema.optionalKey(
    Schema.Array(Schema.Struct({
      role: modelName,
      title: displayName,
      modes: Schema.Array(Schema.Literals(["text", "structured", "embedding", "vision"])).check(Schema.isMinLength(1)),
      streaming: Schema.Boolean,
      tools: Schema.Boolean
    })).check(Schema.isMaxLength(64))
  ),
  capabilities: Schema.Struct({ required: names, optional: names }),
  database: Schema.optionalKey(DatabaseProfile),
  access: Schema.optionalKey(Schema.Struct({ actions: names, tester: Schema.Boolean }))
}

const rules = (manifest: Schema.Struct.Type<typeof fields>): Schema.FilterIssue | true => {
  const {
    id,
    profile,
    outbound,
    database,
    access,
    settings,
    capabilities,
    resources,
    surfaces,
    desktop,
    intelligence,
    jobs,
    events,
    provides,
    uses,
    handles,
    devices,
    agents,
    mcp,
    connections,
    notifications,
    telegram
  } = manifest

  if (outbound && new Set(outbound).size !== outbound.length) return at(["outbound"], "Declare each destination once")
  if (profile === "static" && outbound?.length) return at(["outbound"], "Static sites cannot request outbound access")

  if (settings) {
    const prefix = id.toUpperCase().replaceAll("-", "_") + "_"

    for (const [index, field] of settings.entries()) {
      const path = ["settings", index]

      if (settings.findIndex((other) => other.key === field.key) !== index) {
        return at(path, "Declare " + field.key + " once")
      }
      if (field.choices && new Set(field.choices).size !== field.choices.length) {
        return at([...path, "choices"], "Declare each choice of " + field.key + " once")
      }
      if (!field.key.startsWith(prefix)) return at([...path, "key"], "Start " + field.key + " with " + prefix)
      if (
        (field.kind === "select") !== !!field.choices || (field.kind === "extension-origin") !== !!field.extensionId ||
        (field.generated && field.kind !== "secret")
      ) return at(path, "Setting " + field.key + " does not match its kind " + field.kind)
    }
  }

  const all = [...capabilities.required, ...capabilities.optional]
  const missing = (path: ReadonlyArray<PropertyKey>, grant: string) =>
    all.includes(grant) ? undefined : at(path, "Declare the capability " + grant)

  if (connections) {
    const repeated = connections.findIndex((item, index) =>
      connections.findIndex((other) => other.slot === item.slot) !== index
    )
    if (repeated >= 0) return at(["connections", repeated, "slot"], "Use each account slot once")

    const denied = missing(["connections"], "connections.list") ?? missing(["connections"], "connections.execute")
    if (denied) return denied
  }

  if (access) {
    if (!database || !surfaces?.includes("api") || !access.actions.some((action) => /\.(read|list)$/.test(action))) {
      return at(["access"], "Workspace access requires an API, a database and a read action")
    }

    for (const [index, action] of access.actions.entries()) {
      if (
        access.actions.indexOf(action) !== index || !all.includes(action) ||
        /^(storage|intelligence|connections|agents|notifications|services|jobs|telemetry|events|search|mcp|telegram|apps|references|links|devices|intents)\./
          .test(action)
      ) return at(["access", "actions", index], "Workspace action " + action + " must be a distinct app operation")
    }
  }

  if (profile === "static") {
    if (surfaces?.length !== 1 || surfaces[0] !== "web") {
      return at(["surfaces"], "Static apps require only the web surface")
    }

    const server = Object.entries({
      database,
      settings,
      jobs,
      events,
      provides,
      uses,
      devices,
      agents,
      mcp,
      notifications,
      telegram,
      intelligence,
      resources
    }).find(([, value]) => value !== undefined)
    if (server) return at([server[0]], "Static apps cannot declare " + server[0])
    if (all.length) return at(["capabilities"], "Static apps cannot request capabilities")
  } else {
    if (!database) return at(["database"], "Server apps require a database profile")
    if (!surfaces?.includes("api")) return at(["surfaces"], "Server apps require the api surface")
    if (profile === "data") {
      if (surfaces.includes("worker")) return at(["surfaces"], "Choose the background profile to run a worker")
      if (jobs) return at(["jobs"], "Choose the background profile to run jobs")
      if (all.includes("jobs.run")) return at(["capabilities"], "Choose the background profile to run jobs")
    }
    if (profile === "background") {
      if (!surfaces.includes("worker")) return at(["surfaces"], "Background apps require the worker surface")
      if (!jobs?.length) return at(["jobs"], "Background apps require declared jobs")
    }
  }

  const repeated = all.findIndex((grant, index) => all.indexOf(grant) !== index)
  if (repeated >= 0) return at(["capabilities"], "Declare the capability " + all[repeated] + " once")

  for (
    const [grant, key, entries] of [
      ["agents.run", ["agents"], agents],
      ["intelligence.use", ["agents"], agents],
      ["connections.execute", ["agents"], agents?.filter((agent) => agent.operations?.length)],
      ["jobs.run", ["jobs"], jobs],
      ["events.publish", ["events"], events],
      ["mcp.resources", ["mcp", "resources"], mcp?.resources],
      ["mcp.prompts", ["mcp", "prompts"], mcp?.prompts],
      ["mcp.skills", ["mcp", "skills"], mcp?.skills],
      ["notifications.send", ["notifications"], notifications],
      ["telegram.commands", ["telegram"], telegram],
      ["devices.pair", ["devices", "scopes"], devices?.scopes]
    ] as const
  ) {
    const denied = entries?.length ? missing(key, grant) : undefined
    if (denied) return denied
  }

  for (
    const [path, entries] of [
      [["jobs"], jobs],
      [["events"], events],
      [["agents"], agents],
      [["mcp", "resources"], mcp?.resources],
      [["mcp", "prompts"], mcp?.prompts],
      [["mcp", "skills"], mcp?.skills]
    ] as const
  ) {
    const duplicate = declarations(entries, path)
    if (duplicate) return duplicate
  }

  for (const [index, job] of (jobs ?? []).entries()) {
    const unknown = [...job.capabilities ?? [], ...job.optionalCapabilities ?? []].find((grant) => !all.includes(grant))
    if (unknown) return at(["jobs", index], "Job " + job.name + " uses " + unknown + ", which the app does not declare")
  }

  const operations = violation({ id, profile, capabilities: all, jobs, resources, provides, uses })
  if (operations) return operations

  for (const [index, widget] of (desktop?.widgets ?? []).entries()) {
    if (widget.kind !== "live") continue

    for (const name of [widget.provider, ...widget.actions?.map((item) => item.operation) ?? []]) {
      if (name && !current(provides, name, "home")) {
        return at(["desktop", "widgets", index], "Provide widget operation " + name + " to Home")
      }
    }
  }

  for (const [index, handler] of (handles ?? []).entries()) {
    const { operation, path } = handler

    if (path && !surfaces?.includes("web")) {
      return at(["handles", index, "path"], "Handler " + handler.id + " opens a page, which requires the web surface")
    }
    if (!operation) continue

    const provided = provides?.find((item) =>
      item.name === operation.name && item.version === operation.version && item.audiences.includes("home") &&
      !item.deprecated
    )
    const definition = provided && jobs?.find((item) => item.name === provided.job)
    if (!provided || !definition) {
      return at(["handles", index, "operation"], "Provide handler operation " + operation.name + " to Home")
    }
    if (!accepts(definition.input, sampleDelivery(handler.action))) {
      return at(["handles", index, "operation"], "Job " + definition.name + " must accept an intent delivery")
    }
  }

  for (const [index, command] of (telegram ?? []).entries()) {
    if (!jobs?.some((job) => job.name === command.job && job.capabilities?.includes("telegram.commands"))) {
      return at(["telegram", index, "job"], "Job " + command.job + " must declare telegram.commands")
    }
  }

  if (intelligence?.length) {
    const denied = missing(["intelligence"], "intelligence.use")
    if (denied) return denied

    const role = intelligence.findIndex((item, index) =>
      intelligence.findIndex((other) => other.role === item.role) !== index
    )
    if (role >= 0) {
      return at(["intelligence", role, "role"], "Declare the model role " + intelligence[role].role + " once")
    }
  }

  if (desktop && !surfaces?.includes("web")) return at(["desktop"], "Desktop links require the web surface")

  const resource = resources?.findIndex((item, index) =>
    resources.findIndex((other) => other.name === item.name) !== index
  )
  if (resource !== undefined && resource >= 0) {
    return at(["resources", resource, "name"], "Declare the resource " + resources![resource].name + " once")
  }
  if (surfaces && (!surfaces.length || new Set(surfaces).size !== surfaces.length)) {
    return at(["surfaces"], "Declare each surface once")
  }

  return true
}

/**
 * The manifest format this SDK reads and writes.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const format = 1 as const

/**
 * A signed application manifest. `format` is the manifest's wire version and is independent of the app's `version`.
 * Adding a key, removing one or changing what one accepts bumps `format`, and a reader answers `UnsupportedFormat`
 * for a format it does not know. Each broken rule names the item, for example `["provides", 2, "job"]`. Decode with
 * `decode`, or with `onExcessProperty: "error"`: a plain decode drops a key the manifest does not declare, so a key
 * this format removed would vanish without an error.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Manifest = Schema.Struct(fields).check(Schema.makeFilter(rules))

/**
 * Validated public application metadata.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Manifest = typeof Manifest.Type

/**
 * The manifest is in a format this SDK does not read. `supported` lists the formats it does.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UnsupportedFormat extends Schema.TaggedError<UnsupportedFormat>()("UnsupportedFormat", {
  supported: Schema.NonEmptyArray(Schema.Int)
}) {}

/**
 * Decodes a manifest strictly, reading `format` first. Another format fails `UnsupportedFormat` without reading the
 * rest, so a reader on an older SDK tells an unknown format from an invalid manifest. A key the format does not
 * declare fails with its path.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export const decode = (input: unknown): Effect.Effect<Manifest, Schema.SchemaError | UnsupportedFormat> =>
  Schema.is(Schema.Struct({ format: Schema.Literal(format) }))(input)
    ? Schema.decodeUnknownEffect(Manifest)(input, { onExcessProperty: "error" })
    : Effect.fail(new UnsupportedFormat({ supported: [format] }))

/**
 * The lowercase hex SHA-256 of the manifest's canonical JSON. A release descriptor signs this digest, so it does not
 * depend on the key order the manifest was written in.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const manifestDigest = Effect.fnUntraced(function*(manifest: Manifest) {
  const digest = yield* Digest.Digest
  const encoded = yield* Schema.encodeEffect(Manifest)(manifest)

  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(canonical(encoded as Schema.Json)))
})
