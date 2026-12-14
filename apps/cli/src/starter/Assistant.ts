/**
 * Generated optional writing tools. Only explicit actions may send journal text to a model.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const assistantFiles = {
  "server/Assistant.ts": `import { InstalledSession } from "@envoyos/runtime/Installed"
import { services } from "@envoyos/runtime/Services"
import { Connections } from "@envoyos/sdk/Connections"
import { generateObject, Intelligence, ServiceError } from "@envoyos/sdk/Intelligence"
import { Effect, Option, Schema } from "effect"
import { SqlClient } from "effect/sql"
import type { AssistantInput } from "../shared/Api.ts"

const run = Effect.fn("Journal.assist")(function*(input: typeof AssistantInput.Type) {
  const { key, action, content } = input
  if (action === "issues") {
    const connections = yield* Connections
    const binding = (yield* connections.list).find(item =>
      item.slot === "journal" && item.operations.includes("github.issues.list"))
    if (!binding) return yield* new ServiceError({ reason: "NotConfigured" })

    const result = yield* connections.execute({
      binding: binding.id, revision: binding.revision, operation: "github.issues.list",
      key, input: { state: "open", per_page: 5 }
    })
    if (result.receipt.state !== "completed") return "Request " + result.receipt.state

    const { items } = yield* Schema.decodeUnknownEffect(Schema.Struct({
      items: Schema.Array(Schema.Struct({ title: Schema.String }))
    }))(result.data)
    return items.map(item => item.title).join("\\n") || "No open issues."
  }

  const ai = yield* Intelligence
  const prompt = { key, role: action, input: content, privacy: input.privacy }
  if (action === "classification") {
    const result = yield* generateObject({ ...prompt, input: "Suggest up to five topic tags.\\n" + content },
      Schema.Struct({ tags: Schema.Array(Schema.String).check(Schema.isMaxLength(5)) }))
    return result.tags.join(", ")
  }

  if (action === "embeddings") {
    const sql = yield* SqlClient.SqlClient
    const rows = yield* sql<{ id: string; title: string; content: string }>\`
      SELECT id, title, content FROM entries WHERE id IS DISTINCT FROM \${input.id} AND content <> ''
      ORDER BY "updatedAt" DESC, id LIMIT 5\`
    if (!rows.length) return "Save another entry to find related writing."

    const vector = yield* ai.embed({ ...prompt, privacy: "private" })
    const norm = (v: ReadonlyArray<number>) => Math.sqrt(v.reduce((sum, n) => sum + n * n, 0))
    const matches = yield* Effect.forEach(rows, Effect.fnUntraced(function*(row) {
      const candidate = yield* ai.embed({ ...prompt, input: row.content, key: key + "." + row.id, privacy: "private" })
      const divisor = norm(candidate) * norm(vector)
      if (!divisor || candidate.length !== vector.length) return yield* new ServiceError({ reason: "Malformed" })
      return { title: row.title, score: vector.reduce((sum, n, index) => sum + n * candidate[index], 0) / divisor }
    }))
    return matches.sort((a, b) => b.score - a.score).slice(0, 3).map(item => item.title).join("\\n")
  }

  const instruction = action === "rewriting" ? "Rewrite clearly, preserving the voice and meaning." : "Summarize briefly."
  return (yield* ai.generate({ ...prompt, input: instruction + "\\n" + content })).text
})

export const assist = Effect.fn("Journal.assistRequest")(function*(input: typeof AssistantInput.Type) {
  const session = yield* Effect.serviceOption(InstalledSession)
  if (Option.isNone(session) || session.value.actor.kind !== "owner") return { failure: "Denied" }

  return yield* run(input).pipe(
    Effect.provide(services),
    Effect.provideService(InstalledSession, session.value),
    Effect.match({
      onFailure: error => ({ failure: error instanceof ServiceError ? error.reason : "Unavailable" }),
      onSuccess: text => ({ text })
    })
  )
})
`
}

/** @internal */
export const assistantWeb = {
  "web/src/features/entries/atoms/assist.ts": `import { Effect } from "effect"
import type { AssistantInput } from "../../../../../shared/Api.ts"
import { runtime } from "../../../providers/runtime.ts"
import { api } from "./entries.ts"

export const assist = runtime.mutation(
  Effect.fn("Journal.assist")(function*(payload: typeof AssistantInput.Type) {
    return yield* (yield* api).entries.assist({ payload })
  }),
  []
)
`,
  "web/src/features/entries/components/Assistant.tsx": `import { useDisclosure } from "@envoyos/react/Access"
import { useMutation } from "@envoyos/react/Requests"
import { useState } from "react"
import { Button } from "../../../components/Button.tsx"
import { assist } from "../atoms/assist.ts"

const actions = [
  ["summarization", "Summarize"], ["classification", "Suggest tags"], ["rewriting", "Rewrite"],
  ["embeddings", "Related entries"], ["issues", "Open GitHub issues"]
] as const

export function Assistant({ id, content }: { id: string | null; content: string }) {
  const disclosure = useDisclosure(content)
  const [github, setGithub] = useState(false)
  const task = useMutation(assist)
  const result = task.result
  return (
    <details className="my-4 rounded-lg border border-stone-500/25 p-4 text-sm">
      <summary className="cursor-pointer font-medium">Writing tools</summary>
      <div className="my-3 flex flex-wrap items-center justify-between gap-2">
        <span>{disclosure.allowed ? "External model allowed for the next writing request" : "Local model only"}</span>
        <Button type="button" variant="ghost" aria-pressed={disclosure.allowed} disabled={result.waiting}
          onClick={disclosure.toggle}>{disclosure.allowed ? "Keep local" : "Allow external model once"}</Button>
      </div>
      <p className="mb-3 opacity-70">
        Related entries compares this draft with up to five recent entries locally.
        GitHub reads your connected repository without sending your draft.
      </p>
      <div className="flex flex-wrap gap-1">
        {actions.map(([action, label]) => (
          <Button key={action} type="button" variant="ghost"
            disabled={result.waiting || (action !== "issues" && !content.trim())}
            onClick={() => {
              setGithub(action === "issues")
              task.submit({ action, id, key: crypto.randomUUID(),
                content: action === "issues" ? "" : content, privacy: disclosure.consume() })
            }}>
            {label}
          </Button>
        ))}
      </div>
      <div role="status" className="mt-2 whitespace-pre-wrap wrap-anywhere">
        {result.waiting ? "Working…" : result._tag === "Failure" ? "Unable to connect. Your draft is unchanged." :
          result._tag === "Success" && ("text" in result.value ? result.value.text :
          result.value.failure === "Budget" ? "Budget reached. Review limits in Console." :
          result.value.failure === "NotConfigured" || result.value.failure === "Denied" ?
            github ? "In Console, connect GitHub and grant the journal slot permission to list issues." :
            "Assign a model in Console. Private drafts require a local model." :
            "Request unsuccessful · " + result.value.failure)}
      </div>
    </details>
  )
}
`
}
