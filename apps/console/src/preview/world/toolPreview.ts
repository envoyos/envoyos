/**
 * Tab-local tool history and publisher review.
 * @stability unstable
 * @since 0.0.1
 */
import { type flowHistory, saveFlow, signedTools, type toolPackage, toolRelease } from "@envoyos/protocol/Integrations"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"
import type { Entry } from "../../lib/records.ts"

/** @internal */
export function toolPreview() {
  const history = Atom.make<typeof flowHistory.Type>([])
  const tools = Atom.make<ReadonlyArray<typeof toolPackage.Type>>([])
  const example = { app: "tide", operation: "google.gmail.messages.list", account: "Personal", target: "me" }
  return {
    flows: Atom.make((get) => Effect.succeed(get(history))),
    releases: Atom.make((get) => Effect.succeed(get(tools))),
    input: Atom.make(
      Effect.succeed({
        ...example,
        request: {
          key: "sample",
          binding: crypto.randomUUID(),
          revision: 1,
          operation: example.operation,
          input: { q: "is:unread" }
        }
      })
    ),
    change: (action: string, row: Entry, value: string, get: Atom.FnContext) => {
      if (action === "saveFlow") {
        return Effect.gen(function*() {
          const args = yield* Schema.decodeUnknownEffect(saveFlow)(row)
          get.set(history, [
            { ...args, enabled: true, nextAt: null, steps: args.receipts.map(() => example), runs: [] },
            ...get(history)
          ])
        })
      }
      if (action === "controlFlow") {
        return Effect.sync(() => {
          get.set(
            history,
            get(history).flatMap((flow) =>
              flow.id !== row.id
                ? [flow]
                : row.action === "delete"
                ? []
                : [{
                  ...flow,
                  enabled: row.action !== "pause",
                  runs: row.action === "run"
                    ? [{
                      id: crypto.randomUUID(),
                      updated: Date.now(),
                      status: "completed",
                      receipts: flow.steps.map(() => crypto.randomUUID()),
                      reason: null
                    }, ...flow.runs]
                    : flow.runs
                }]
            )
          )
        })
      }
      if (action === "proposeTools") {
        return Effect.gen(function*() {
          const signed = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(signedTools))(value)
          const release = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(toolRelease))(signed.descriptor)
          get.set(tools, [{
            ...release,
            id: crypto.randomUUID(),
            slug: release.id,
            state: "draft",
            publisher: "Preview only",
            digest: "preview",
            tools: release.tools.map((t) => ({
              ...t,
              risk: "preview",
              schema: "Preview",
              target: "sample",
              scopes: []
            }))
          }, ...get(tools)])
        })
      }
      if (action === "publishTools") {
        return Effect.sync(() =>
          get.set(
            tools,
            get(tools).flatMap((t) =>
              t.id !== row.id ? [t] : row.action === "activate" ? [{ ...t, state: "active" }] : []
            )
          )
        )
      }
    }
  }
}
