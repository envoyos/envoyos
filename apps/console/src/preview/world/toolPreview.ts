/**
 * Tab-local tool history and publisher review.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type flowHistory,
  oauthProvider,
  saveFlow,
  signedTools,
  type toolPackage,
  toolRelease
} from "@envoyos/protocol/Integrations"
import { toolSources } from "@envoyos/protocol/ToolSources"
import { Invalid } from "@envoyos/sdk/Errors"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"
import type { DisplayRecord } from "../../lib/displayRecord.ts"
import type { createWorld } from "./console.ts"
import { fingerprint, verifyPublisher } from "./publisher.ts"
import { builtIn, toolRuns } from "./toolRuns.ts"

type Release = typeof toolPackage.Type
function example(version: number, state: Release["state"]): Release {
  const item = builtIn("github.issues.list")!
  return {
    id: crypto.randomUUID(),
    version,
    state,
    slug: "triage",
    publisher: "Example publisher",
    digest: "example-" + version,
    format: "openapi",
    host: item.host,
    tools: [{
      name: "issues",
      from: "listIssues",
      operation: item.name,
      schema: JSON.stringify(item.input.schema),
      risk: item.risk,
      target: item.target,
      scopes: item.scopes
    }]
  }
}

/** @internal */
export function toolPreview(fixtures: ReturnType<typeof createWorld>["fixtures"], empty: boolean) {
  const calls = toolRuns(fixtures)
  const history = Atom.make<typeof flowHistory.Type>([]).pipe(Atom.keepAlive)
  const steps = new Map<string, ReadonlyArray<string>>()
  const tools = Atom.make<ReadonlyArray<Release>>(empty ? [] : [example(2, "draft"), example(1, "active")]).pipe(
    Atom.keepAlive
  )
  const deployed = new Map<string, Release>()
  type Flow = typeof flowHistory.Type[number]
  type Run = Flow["runs"][number]
  const advance = (flow: Flow, run: Run): Flow => {
    if (!flow.enabled || run.status !== "pending") return flow
    const receipts = [...run.receipts]
    const finish = (status: string, reason: string | null): Flow => ({
      ...flow,
      enabled: status !== "failed" || flow.onFailure !== "pause",
      runs: flow.runs.map((old) => old.id === run.id ? { ...run, updated: Date.now(), status, receipts, reason } : old)
    })
    try {
      const previous = fixtures.executions.find((item) => item.id === receipts.at(-1))
      if (previous) {
        if (previous.state === "pending") return flow
        if (previous.state !== "approved") return finish("failed", "Request rejected")
        calls.complete(String(previous.id))
      }

      for (const id of (steps.get(flow.id) ?? []).slice(receipts.length)) {
        const step = calls.step(id)
        const receipt = calls.run({ ...step.request, app: step.app, key: crypto.randomUUID() }, "workflow")
        receipts.push(receipt.id)
        if (receipt.state === "pending") return finish("pending", "Approval required")
      }
      return finish("completed", null)
    } catch {
      return finish("failed", "Check app access")
    }
  }

  const control = (flow: Flow, action: unknown) => {
    if (action === "pause") return { ...flow, enabled: false, nextAt: null }
    if (action === "enable") {
      const nextAt = flow.trigger.kind === "interval" ? Date.now() + flow.trigger.everyMs : null
      return flow.runs.reduce(advance, { ...flow, enabled: true, nextAt })
    }
    const run = { id: crypto.randomUUID(), updated: Date.now(), status: "pending", receipts: [], reason: null }
    return advance({ ...flow, runs: [run, ...flow.runs] }, run)
  }

  return {
    flows: Atom.make((get) => Effect.succeed(get(history))),
    releases: Atom.make((get) => Effect.succeed(get(tools))),
    input: calls.input,
    schema: calls.schema,
    registrations: Atom.make(
      Effect.succeed(
        oauthProvider.literals.map((provider) => ({
          provider,
          callback: "https://api.example.com/integrations/" + provider + "/callback",
          missing: provider === "cloudflare" ? ["Client ID", "Client secret"] : []
        }))
      )
    ),
    change: (
      action: string,
      row: DisplayRecord,
      value: string,
      get: Atom.FnContext
    ): Effect.Effect<unknown, unknown> | undefined => {
      if (action === "saveFlow") {
        return Effect.gen(function*() {
          const args = yield* Schema.decodeUnknownEffect(saveFlow)(row)
          const saved = yield* Effect.try(() => args.receipts.map((id) => {
            const { app, account, target, request } = calls.step(id)
            return { app, account, target, operation: request.operation }
          }))
          steps.set(args.id, args.receipts)
          get.set(history, [
            {
              ...args,
              enabled: true,
              nextAt: args.trigger.kind === "interval" ? Date.now() + args.trigger.everyMs : null,
              steps: saved,
              runs: []
            },
            ...get(history)
          ])
        })
      }
      if (action === "controlFlow") {
        return Effect.sync(() => {
          get.set(
            history,
            get(history).flatMap((flow) =>
              flow.id !== row.id ? [flow] : row.action === "delete" ? [] : [control(flow, row.action)]
            )
          )
          if (row.action === "delete") steps.delete(String(row.id))
        })
      }
      if (action === "proposeTools") {
        return Effect.gen(function*() {
          const signed = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(signedTools))(value)
          const proof = yield* verifyPublisher(signed)
          const pending = get(tools).filter((t) => t.state === "draft")
          if (pending.some((t) => t.digest === proof.digest)) return
          if (pending.length >= 32) return yield* Effect.fail("Too many drafts")
          const release = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(toolRelease), {
            onExcessProperty: "error"
          })(signed.descriptor)
          const names = toolSources(release)
          if (
            release.version > 2147483647 || URL.parse(release.host)?.origin !== release.host ||
            !release.host.startsWith("https://") ||
            new Set(release.tools.map((t) => t.name)).size !== release.tools.length
          ) return yield* Effect.fail("Invalid release")
          const mapped = yield* Effect.forEach(release.tools, (t) => {
            const item = builtIn(t.operation)
            if (
              !item || !names?.has(t.from) || (item.host ? item.host !== release.host : item.provider !== "posthog")
            ) {
              return Effect.fail("Invalid mapping")
            }
            const { name, input, output, risk, target, scopes } = item
            return fingerprint(JSON.stringify([{ name, input, output }, risk, scopes, target, release.host])).pipe(
              Effect.mapError(() => "Invalid schema"),
              Effect.map((schema) => ({ ...t, risk, schema, target, scopes }))
            )
          })
          get.set(tools, [{
            ...release,
            id: crypto.randomUUID(),
            slug: release.id,
            state: "draft",
            ...proof,
            tools: mapped
          }, ...get(tools)])
          // The API refuses an unverified or malformed release as Invalid, so preview does too.
        }).pipe(Effect.mapError(() => new Invalid({})))
      }
      if (action === "publishTools") {
        return Effect.try(() => {
          const rows = get(tools)
          const selected = rows.find((t) => t.id === row.id && t.digest === row.digest)
          if (!selected) throw new Error("Missing release")
          const old = rows.find((t) => t.slug === selected.slug && t.state === "active")
          const previous = old ?? deployed.get(selected.slug)
          const activate = row.action === "activate"
          if (
            activate &&
            (selected.state !== "draft" ||
              previous && (previous.version >= selected.version || previous.publisher !== selected.publisher))
          ) throw new Error("Conflicting release")
          if (activate) deployed.set(selected.slug, selected)
          else if (selected.state === "active") deployed.set(selected.slug, selected)
          const rest = rows.filter((t) => t !== selected && (!activate || t !== old))
          get.set(tools, activate ? [{ ...selected, state: "active" }, ...rest] : rest)
        })
      }
      const change = calls.change(action, row)
      if (action !== "decideOperation") return change
      return change?.pipe(Effect.tap(() => Effect.sync(() => {
        get.set(
          history,
          get(history).map((flow) => {
            const run = flow.runs.find((item) => item.receipts.at(-1) === row.id)
            return run ? advance(flow, run) : flow
          })
        )
      })))
    }
  }
}
