/**
 * Versioned declarations shared by the CLI, applications and host.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { Template } from "./Agents.ts"
import { capability, Discovery } from "./Capability.ts"
import { Requirement } from "./Connections.ts"
import { Topics } from "./Events.ts"
import { applicationId, modelName } from "./Identifiers.ts"
import { Declarations } from "./Jobs.ts"
import { Mcp } from "./Mcp.ts"
import { Categories } from "./Notifications.ts"
import { Commands } from "./Telegram.ts"
import { Tools } from "./Tools.ts"
import { Definition, destination } from "./Widgets.ts"

/**
 * Safe public name shared by release defaults, owner overrides and operator locks.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const displayName = Schema.NonEmptyString.check(Schema.isMaxLength(128), Schema.isPattern(/\S/))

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

const desktopLink = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/)),
  name: displayName,
  path: destination
})

const uniqueDesktopIds = Schema.makeFilter((items: ReadonlyArray<{ readonly id: string }>) =>
  new Set(items.map((item) => item.id)).size === items.length || "Duplicate desktop ID"
)

const desktopLinks = Schema.Array(desktopLink).check(Schema.isMaxLength(16), uniqueDesktopIds)

const widgetValue = Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(64))

const metric = {
  value: widgetValue,
  caption: Schema.optionalKey(displayName)
}

/**
 * Public release metadata rendered by Home. Values are plain text. Trend samples
 * run oldest to newest. Each link resolves at the installation origin.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DesktopWidget = Schema.Union([
  Definition,
  Schema.Struct({
    ...desktopLink.fields,
    kind: Schema.optionalKey(Schema.Literal("text")),
    text: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(256))
  }),
  Schema.Struct({ ...desktopLink.fields, kind: Schema.Literal("metric"), ...metric }),
  Schema.Struct({
    ...desktopLink.fields,
    kind: Schema.Literal("trend"),
    ...metric,
    points: Schema.Array(Schema.Finite).check(Schema.isMinLength(2), Schema.isMaxLength(64))
  }),
  Schema.Struct({
    ...desktopLink.fields,
    kind: Schema.Literal("list"),
    rows: Schema.Array(Schema.Struct({ label: displayName, value: widgetValue })).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(6)
    )
  }),
  Schema.Struct({
    ...desktopLink.fields,
    kind: Schema.Literal("shortcuts"),
    links: Schema.Array(desktopLink).check(Schema.isMinLength(1), Schema.isMaxLength(6), uniqueDesktopIds)
  })
])

/**
 * A single Home widget, namespaced by the installation and its stable widget ID.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DesktopWidget = typeof DesktopWidget.Type

/**
 * Home displays publisher widgets and opens links at the installation origin.
 * Commands open routes. Each route must enforce its own permissions.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Desktop = Schema.Struct({
  shortcuts: Schema.optionalKey(desktopLinks),
  commands: Schema.optionalKey(desktopLinks),
  widgets: Schema.optionalKey(Schema.Array(DesktopWidget).check(Schema.isMaxLength(8), uniqueDesktopIds))
})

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

/**
 * The application version is independent of the manifest wire version.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Manifest = Schema.Struct({
  format: Schema.Literal(1),
  id: applicationId,
  profile: Schema.optionalKey(Profile),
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
  icon: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/))),
  surfaces: Schema.optionalKey(Schema.Array(Schema.Literals(["web", "worker", "api"]))),
  desktop: Schema.optionalKey(Desktop),
  dashboard: Schema.optionalKey(Dashboard),
  settings: Schema.optionalKey(Schema.Array(Setting).check(Schema.isMaxLength(32))),
  resources: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({ name: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/)), label: displayName })
    )
  ),
  connections: Schema.optionalKey(Schema.Array(Requirement).check(Schema.isMinLength(1), Schema.isMaxLength(32))),
  jobs: Schema.optionalKey(Declarations),
  events: Schema.optionalKey(Topics),
  tools: Schema.optionalKey(Tools),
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
}).check(
  Schema.makeFilter(
    (
      {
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
        tools,
        agents,
        mcp,
        connections,
        notifications,
        telegram
      }
    ) => {
      if (outbound && (new Set(outbound).size !== outbound.length || (profile === "static" && outbound.length))) {
        return "Declare each destination once. Static sites cannot request outbound access."
      }
      if (settings) {
        const prefix = id.toUpperCase().replaceAll("-", "_") + "_"
        if (new Set(settings.map((field) => field.key)).size !== settings.length) return "Duplicate setting"
        for (const field of settings) {
          if (field.choices && new Set(field.choices).size !== field.choices.length) return "Duplicate setting choice"
          if (
            !field.key.startsWith(prefix) || (field.kind === "select") !== !!field.choices ||
            (field.kind === "extension-origin") !== !!field.extensionId || (field.generated && field.kind !== "secret")
          ) {
            return "Invalid app setting"
          }
        }
      }
      const all = [...capabilities.required, ...capabilities.optional]

      if (
        connections &&
        (new Set(connections.map((item) => item.slot)).size !== connections.length ||
          !all.includes("connections.list") || !all.includes("connections.execute"))
      ) return "Use distinct account slots and declare connections.list and connections.execute"

      if (access) {
        if (
          !database || !surfaces?.includes("api") || !access.actions.some((action) => /\.(read|list)$/.test(action))
        ) {
          return "Workspace access requires an API, database and read action"
        }
        if (
          new Set(access.actions).size !== access.actions.length ||
          access.actions.some((action) =>
            !all.includes(action) ||
            /^(storage|intelligence|connections|agents|notifications|services|jobs|telemetry|events|search|mcp|telegram)\./
              .test(action)
          )
        ) {
          return "Workspace actions must be distinct app operations"
        }
      }
      if (profile === "static") {
        if (surfaces?.length !== 1 || surfaces[0] !== "web") return "Static apps require only the web surface"
        if (
          database || settings || jobs || events || tools || agents || mcp || notifications || telegram ||
          intelligence ||
          resources || all.length
        ) return "Static apps cannot declare server resources or grants"
      } else if (profile) {
        if (!database || !surfaces?.includes("api")) return "Server apps require an API and a database profile"
        if (profile === "data" && (surfaces.includes("worker") || jobs || all.includes("jobs.run"))) {
          return "Choose the background profile to run jobs"
        }
        if (profile === "background" && (!surfaces.includes("worker") || !jobs?.length)) {
          return "Background apps require a worker and declared jobs"
        }
      }

      if (new Set(all).size !== all.length) return "Declare each capability once"
      for (
        const [grant, entries] of [
          ["agents.run", agents],
          ["intelligence.use", agents],
          ["connections.execute", agents?.filter((agent) => agent.operations?.length)],
          ["jobs.run", jobs],
          ["events.publish", events],
          ["mcp.tools", tools],
          ["mcp.resources", mcp?.resources],
          ["mcp.prompts", mcp?.prompts],
          ["mcp.skills", mcp?.skills],
          ["notifications.send", notifications],
          ["telegram.commands", telegram]
        ] as const
      ) {
        if (entries?.length && !all.includes(grant)) return "Missing capability " + grant
      }
      for (const entries of [jobs, events, tools, agents, mcp?.resources, mcp?.prompts, mcp?.skills]) {
        if (entries && new Set(entries.map((item) => item.name)).size !== entries.length) return "Duplicate declaration"
      }
      for (const job of jobs ?? []) {
        if (
          [...job.capabilities ?? [], ...job.optionalCapabilities ?? []].some((capability) => !all.includes(capability))
        ) return "Unknown job capability"
      }
      for (const tool of tools ?? []) {
        const job = jobs?.find((item) => item.name === tool.job)
        if (!job?.capabilities?.includes("mcp.tools")) {
          return "Missing MCP job"
        }
        if (job.input.type !== "object" || job.output.type !== "object") {
          return "MCP jobs require object input and output"
        }
      }
      for (const widget of desktop?.widgets ?? []) {
        if (widget.kind !== "live") continue

        for (const name of [widget.provider, ...widget.actions?.map((item) => item.job) ?? []]) {
          if (!name) continue

          const job = jobs?.find((item) => item.name === name)
          if (!job || job.intervalMinutes || job.recurring) return "Missing on-demand widget job"
        }
      }

      for (const command of telegram ?? []) {
        if (!jobs?.some((job) => job.name === command.job && job.capabilities?.includes("telegram.commands"))) {
          return "Missing Telegram job"
        }
      }
      if (intelligence?.length) {
        if (!all.includes("intelligence.use")) return "Declare intelligence.use for model roles"
        if (new Set(intelligence.map((item) => item.role)).size !== intelligence.length) return "Duplicate model role"
      }
      if (desktop && !surfaces?.includes("web")) return "Desktop links require a web surface"
      if (resources && new Set(resources.map((r) => r.name)).size !== resources.length) return "Duplicate resource"
      if (surfaces && (!surfaces.length || new Set(surfaces).size !== surfaces.length)) {
        return "Expected unique surfaces"
      }

      return true
    }
  )
)

/**
 * Validated public application metadata.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Manifest = typeof Manifest.Type

/**
 * Whether the host may stop an idle installation until its next job is due. Only background apps with no web surface
 * qualify. Core calls `/envoyos/document` on an app that declares `sharing.documents`, so such an app stays running.
 * The host still keeps paused, pending and restoring installations out of the sleep policy.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const sleeps = (manifest: Manifest): boolean =>
  manifest.profile === "background" && !manifest.surfaces?.includes("web") &&
  !manifest.capabilities.required.includes("sharing.documents") &&
  !manifest.capabilities.optional.includes("sharing.documents")

/**
 * Validate an author declaration at startup and preserve its capability literals for discovery.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const Application = {
  make<const A extends Omit<Manifest, "format">>(input: A) {
    const manifest = { ...input, format: 1 as const }

    Schema.decodeUnknownSync(Manifest)(manifest, { onExcessProperty: "error" })

    return manifest
  }
}

/**
 * Query only declared operations. A dynamic or untrusted name outside the declaration fails closed.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fnUntraced(function*<A extends Manifest>(
  application: A,
  name: NoInfer<A["capabilities"]["required" | "optional"][number]>,
  resource?: string
) {
  const { required, optional } = application.capabilities

  if (!required.includes(name) && !optional.includes(name)) return { _tag: "Denied" } as const

  return yield* (yield* Discovery).lookup(name, resource)
})
