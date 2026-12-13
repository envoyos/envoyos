/**
 * Keep domain operations in the waterfall and charge routine query time to the nearest visible span.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Exit, Option, Tracer } from "effect"

import { attributes, failureCode, fields } from "../Attributes.ts"

const domains = new Set([
  "AI",
  "Access",
  "Accounts",
  "Agents",
  "Approvals",
  "Attempts",
  "Bindings",
  "Cloudflare",
  "Credentials",
  "Evaluations",
  "Events",
  "FixtureItems",
  "GitHub",
  "Google",
  "Instructions",
  "Integrations",
  "Knowledge",
  "LocalTools",
  "Machines",
  "Mcp",
  "Memory",
  "Notifications",
  "Passkeys",
  "Provider",
  "Runs",
  "Schedules",
  "Captures",
  "CaptureParsing",
  "ModelJobs",
  "Ask",
  "Search",
  "Settings",
  "Sharing",
  "Storage",
  "Tools",
  "Uploads",
  "Webhooks",
  "Workflows",
  "Workspace",
  "Sessions",
  "Invitations",
  "Identity",
  "Share",
  "Files",
  "Telemetry",
  "Incidents"
])

const background = new Set([
  "Events.dispatch",
  "Events.reserve",
  "Agents.tick",
  "Integrations.sync",
  "Integrations.health",
  "Integrations.recover",
  "Notifications.tick",
  "Webhooks.deliver",
  "Memory.expire",
  "Events.observeApplications",
  "Telemetry.collect"
])

const visible = (name: string) =>
  name === "http.request" || domains.has(name.split(".")[0]) && /^[A-Z][A-Za-z]+\.[a-z][a-zA-Z]+$/.test(name)

const kinds = { internal: 1, server: 2, client: 3, producer: 4, consumer: 5 }

type Operation = {
  span: Tracer.Span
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
  readonly slowMs: number
  readonly emit: (span: object) => void
  readonly observe?: (operation: string, elapsed: number, outcome: string) => void
}

/**
 * Flatten SQL driver wrappers, retain individual slow or failed statements and preserve linked attempts.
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
      const current = record ? { span, queries: 0, elapsed: 0, longest: 0, failures: 0 } : owner

      if (current) owners.set(span, current)

      const inherited = owner?.span.attributes.get("app")

      if (record && typeof inherited === "string") span.attribute("app", inherited)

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

        if (domain || sql) policy.observe?.(sql ? "PostgreSQL.query" : name, elapsed, error ?? "Success")

        if (sql ? !error && elapsed < policy.slowMs : !record && !(domain && error)) return
        if (!span.sampled || parseInt(span.traceId.slice(-8), 16) / 4294967296 >= policy.sample) return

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

        if (error) safe["error.type"] = error

        safe.outcome ??= error ?? (Number(safe.status) >= 500 ? "Failed" : "Success")

        const status = Number(safe.status)
        const failed = error && error !== "Cancelled" || status >= 500
        const statement = sql
          ? /^\s*(select|update|delete|insert|with|call)\b/i.exec(String(span.attributes.get("db.query.text")))?.[1]
          : undefined

        policy.emit({
          traceId: span.traceId,
          spanId: span.spanId,
          parentSpanId: ancestor?.spanId ?? (parent?._tag === "ExternalSpan" ? parent.spanId : undefined),
          name: sql
            ? "PostgreSQL " + (statement?.toUpperCase() ?? "query")
            : name === "http.request" && safe.operation
            ? safe.method + " " + safe.operation
            : name,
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
