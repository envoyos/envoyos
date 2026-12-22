/**
 * Keep domain operations in the waterfall and charge routine query time to the nearest visible span.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Exit, Option, Tracer } from "effect"

import { attributes, failureCode, fields, references } from "../Attributes.ts"

const domains: ReadonlySet<string> = new Set([
  "AI",
  "Installed",
  "Registry",
  "Jobs",
  "Automations",
  "Worker",
  "Workers",
  "Telegram",
  "Access",
  "AccountOverviews",
  "Accounts",
  "Activity",
  "ActivityLog",
  "Agents",
  "Alerts",
  "Analytics",
  "Approvals",
  "Ask",
  "AskAngles",
  "AskChat",
  "AskNotes",
  "AskSubjects",
  "Attempts",
  "AuditLog",
  "Bindings",
  "BotButtons",
  "BotReplies",
  "CaptureParsing",
  "CaptureRestore",
  "Captures",
  "Cloudflare",
  "Conversations",
  "Credentials",
  "Cycles",
  "Devices",
  "Directory",
  "DraftCheck",
  "DriftAlerts",
  "DriftTriage",
  "Engagement",
  "Evaluations",
  "Events",
  "ExperimentArms",
  "Experiments",
  "FeedbackReasons",
  "Feeds",
  "Files",
  "FixtureItems",
  "GitHub",
  "Google",
  "HealthDaily",
  "HealthExplain",
  "Idempotency",
  "Identity",
  "Instructions",
  "Integrations",
  "Invitations",
  "Knowledge",
  "Library",
  "LightRefresh",
  "LocalTools",
  "Machines",
  "MatchAsk",
  "MatchJudge",
  "Mcp",
  "Memory",
  "MemoryContext",
  "MemoryReads",
  "Mentions",
  "ModelJobs",
  "MorningBrief",
  "MorningBriefText",
  "Notifications",
  "Overlay",
  "Passkeys",
  "People",
  "PeopleLists",
  "PeopleStats",
  "PersonSummaries",
  "Plans",
  "PostCards",
  "Posting",
  "Posts",
  "Progress",
  "Provider",
  "Publishing",
  "Rebuilds",
  "References",
  "Related",
  "Reminders",
  "ReplyWindows",
  "Results",
  "Retention",
  "Runs",
  "Schedules",
  "Screenshots",
  "Search",
  "Sessions",
  "Settings",
  "Share",
  "Sharing",
  "Spend",
  "Storage",
  "StoredMedia",
  "SuggestionFeedback",
  "SuggestionMedia",
  "SuggestionTags",
  "Suggestions",
  "Tagger",
  "Tags",
  "TelegramActions",
  "TelegramLinks",
  "Telemetry",
  "Titles",
  "Tools",
  "Topics",
  "Trends",
  "Uploads",
  "UserSettings",
  "Users",
  "Webhooks",
  "WhatWorks",
  "WindowClaims",
  "Workflows",
  "Workspace"
])

const background: ReadonlySet<string> = new Set([
  "Workflows.expire",
  "Workflows.recoverInstalled",
  "Workflows.recover",
  "Workflows.sweep",
  "Workflows.schedules",
  "Workflows.deliver",
  "Agents.expire",
  "Agents.dispatch",
  "Agents.join",
  "Agents.claim",
  "Events.search",
  "Events.searchRebuild",
  "Events.live",
  "Events.webhooks",
  "Events.inbox",
  "Events.apps",
  "Automations.tick",
  "ToolFlows.tick",
  "Storage.move",
  "Search.publish",
  "Search.embed",
  "Search.retire",
  "Schedules.tick",
  "Workers.recover",
  "Notifications.poll",
  "Events.reserve",
  "Integrations.sync",
  "Integrations.health",
  "Integrations.recover",
  "Notifications.tick",
  "Webhooks.poll",
  "Retention.run",
  "Memory.expire",
  "Events.observeApplications",
  "Telemetry.collect",
  "Recovery.health",
  "Recovery.reports"
])

const visible = (name: string) =>
  name === "http.request" || name.length <= 135 && /^Worker\.[a-z][a-z0-9_-]*(?:\.[a-z][a-z0-9_-]*)+$/.test(name) ||
  domains.has(name.split(".")[0]) && /^[A-Z][A-Za-z]+\.[a-z][a-zA-Z]+$/.test(name)

const kinds = { internal: 1, server: 2, client: 3, producer: 4, consumer: 5 }

type Operation = {
  span: Tracer.Span
  request: boolean
  queries: number
  elapsed: number
  longest: number
  failures: number
}

/**
 * Waterfall policy and synchronous, nonblocking handoff to the scoped exporter.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Waterfall {
  readonly sample: number
  readonly service?: string
  readonly slowMs: number
  readonly emit: (span: object) => void
  readonly retain?: (entry: Record<string, unknown>, failed: boolean) => void
  readonly observe?: (operation: string, elapsed: number, outcome: string) => void
}

/**
 * Flatten SQL driver wrappers, retain statement timings for requests and preserve linked attempts.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const waterfall = (policy: Waterfall) => {
  const owners = new WeakMap<Tracer.AnySpan, Operation>()

  return Tracer.make({
    span(options) {
      const span = Tracer.nativeTracer.span(options)
      const parent = Option.getOrUndefined(options.parent)
      const owner = parent && owners.get(parent)
      const name = options.name
      const domain = visible(name)
      const record = domain && !background.has(name)
      const current = record
        ? {
          span,
          request: name === "http.request" || owner?.request === true,
          queries: 0,
          elapsed: 0,
          longest: 0,
          failures: 0
        }
        : owner

      if (current) owners.set(span, current)

      if (record && owner) {
        for (const key of ["app", ...references]) {
          const inherited = owner.span.attributes.get(key)

          if (typeof inherited === "string" && !span.attributes.has(key)) span.attribute(key, inherited)
        }
      }

      const end = span.end.bind(span)

      span.end = (time, exit) => {
        end(time, exit)

        const elapsed = Number(time - options.startTime) / 1e6
        const error = Exit.isFailure(exit) ? failureCode(exit.cause) : undefined
        const sql = span.attributes.has("db.query.text") || span.attributes.has("effect.sql.method")

        if (sql && owner) {
          owner.queries++
          owner.elapsed += elapsed
          owner.longest = Math.max(owner.longest, elapsed)
          if (error) owner.failures++
        }

        if (domain || sql) {
          policy.observe?.(
            sql ? "PostgreSQL.query" : name.startsWith("Worker.") ? "Worker.execute" : name,
            elapsed,
            error ?? "Success"
          )
        }

        // A fast, successful query is noise. Its request span still carries the `db.query.*` totals.
        const slow = sql && elapsed >= policy.slowMs
        if (sql ? !error && !slow : !record && !(domain && error)) return
        // Failed and slow spans are what an operator looks for, so head sampling never drops them.
        const sampled = span.sampled && parseInt(span.traceId.slice(-8), 16) / 4294967296 < policy.sample
        if (!error && !slow && !sampled) return

        const safe = fields(span.attributes)
        const ancestor = owner?.span
        const app = ancestor?.attributes.get("app")

        if (typeof app === "string" && !safe.app) Object.assign(safe, fields([["app", app]]))

        if (record && current && current.queries) {
          safe["db.query.count"] = current.queries
          safe["db.query.total_ms"] = current.elapsed
          safe["db.query.max_ms"] = current.longest
          safe["db.query.failed"] = current.failures
        }

        if (error) {
          safe["error.type"] = error
          safe.reason = error
        }
        if (policy.service) safe.service = policy.service

        safe.outcome ??= error ?? (Number(safe.status) >= 500 ? "Failed" : "Success")

        const status = Number(safe.status)
        const failed = error && error !== "Cancelled" || status >= 500 || safe.outcome === "Failed" ||
          safe.outcome === "deny"
        const statement = sql
          ? /^\s*(select|update|delete|insert|with|call)\b/i.exec(String(span.attributes.get("db.query.text")))?.[1]
          : undefined

        const operation = sql
          ? "PostgreSQL " + (statement?.toUpperCase() ?? "query")
          : name === "http.request" && safe.operation
          ? safe.method + " " + safe.operation
          : name
        const parentSpanId = ancestor?.spanId ?? (parent?._tag === "ExternalSpan" ? parent.spanId : undefined)

        policy.retain?.({
          ...safe,
          at: Number(options.startTime) / 1e6,
          durationMs: elapsed,
          operation,
          trace: span.traceId,
          span: span.spanId,
          parent: parentSpanId
        }, failed)
        policy.emit({
          traceId: span.traceId,
          spanId: span.spanId,
          parentSpanId,
          name: operation,
          kind: sql ? 3 : kinds[span.kind],
          startTimeUnixNano: String(options.startTime),
          endTimeUnixNano: String(time),
          attributes: attributes(safe),
          links: span.links.slice(0, 8).map(({ span }) => ({ traceId: span.traceId, spanId: span.spanId })),
          status: { code: failed ? 2 : 0 }
        })
      }

      return span
    }
  })
}
