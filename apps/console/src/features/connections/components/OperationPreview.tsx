/**
 * Preview a proposed operation on the server without executing it.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Textarea } from "@envoyos/ui/textarea"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { humanize } from "../../../lib/humanize.ts"
import { previewOperation, runTool } from "../atoms/tools.ts"
import type { Binding } from "../model/binding.ts"
import { ToolFields } from "./ToolFields.tsx"

const readInput = Schema.decodeOption(Schema.fromJsonString(Schema.JsonObject))

/**
 * Check a call through `binding`, then run it. Key the component by the binding's revision, so a changed grant
 * starts over.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OperationPreview({ binding }: { binding: Binding }) {
  const { href } = useScreen()
  const run = useWrite(runTool(binding.id))
  const check = useWrite(previewOperation(binding.id))
  const [retry, setRetry] = useState("")
  const [submitted, setSubmitted] = useState("")
  const [operation, setOperation] = useState(binding.operations[0] ?? "")
  const [value, setValue] = useState("{}")

  const input = readInput(value)
  const review = AsyncResult.isSuccess(check.result) && !check.pending ? check.result.value : undefined

  function edited() {
    setSubmitted("")
    check.reset()
  }

  function call(key: string) {
    return Option.isSome(input) &&
      { app: binding.app, call: { revision: binding.revision, operation, key, input: input.value } }
  }

  return (
    <details className="mb-3 min-w-0 rounded-lg border border-hairline p-4">
      <summary className="cursor-pointer font-medium">Preview request</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-xs text-fg-muted">
          Use example values. This checks permissions and fields without contacting the provider.
        </p>
        <Choice
          label="Operation"
          value={operation}
          options={binding.operations.map((id) => ({ id, name: humanize(id) }))}
          change={(name) => {
            setOperation(name)
            setValue("{}")
            edited()
          }}
        />
        {operation && (
          <ToolFields
            key={operation}
            name={operation}
            value={Option.getOrUndefined(input) ?? {}}
            change={(next) => {
              setValue(JSON.stringify(next, null, 2))
              edited()
            }}
          />
        )}
        <label className="grid gap-1.5">
          Example input (JSON)
          <Textarea
            autoResize={false}
            aria-invalid={Option.isNone(input)}
            spellCheck={false}
            className="min-h-24 font-mono text-xs"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              edited()
            }}
          />
        </label>
        <p role="status" className="-mt-2 min-h-4 text-xs text-danger">
          {Option.isNone(input) && "Enter a valid JSON object."}
        </p>
        <Button
          className="justify-self-start"
          loading={check.pending}
          disabled={!operation || check.pending || Option.isNone(input)}
          onClick={() => {
            const key = crypto.randomUUID()
            const request = call(key)
            if (!request) return

            setRetry(key)
            setSubmitted("")
            void check.submit(request)
          }}
        >
          Check request
        </Button>
        {review && (
          <div role="status" className="grid gap-2 rounded-md bg-field p-3 text-xs wrap-anywhere">
            <strong title={review.operation}>{humanize(review.operation)}</strong>
            <code>{review.target}</code>
            <span>{review.approval ? "Owner approval required" : "No approval required"}</span>
            <span>
              {review.dailyRemaining === null ? "No daily limit" : review.dailyRemaining + " calls left today"}
            </span>
            <span>
              <span className="mr-2 text-fg-muted">Input fields</span>
              {review.inputFields.join(", ") || "None"}
            </span>
          </div>
        )}
        {review && Option.isSome(input) && (
          <Button
            className="justify-self-start"
            disabled={run.pending || submitted === retry && AsyncResult.isSuccess(run.result)}
            onClick={() => {
              const request = call(retry)
              if (!request) return

              setSubmitted(retry)
              void run.submit(request)
            }}
          >
            {review.approval ? "Request approval" : submitted === retry ? "Retry same request" : "Run tool"}
          </Button>
        )}
        {submitted === retry && submitted && AsyncResult.isSuccess(run.result) && !run.pending && (
          <div className="grid gap-2">
            <pre className="max-h-72 overflow-auto rounded-lg bg-field p-3 text-xs whitespace-pre-wrap wrap-anywhere">
              {JSON.stringify(run.result.value, null, 2)}
            </pre>
            <a className="text-accent-700" href={href("executions")}>Open history and approvals</a>
          </div>
        )}
        {submitted && AsyncResult.isFailure(run.result) && (
          <p role="alert" className="text-danger">
            {run.message({ fallback: "Couldn’t run the request. Check history before retrying." })}{" "}
            Retry keeps the same request ID.
          </p>
        )}
        {AsyncResult.isFailure(check.result) && (
          <p role="alert" className="text-danger">
            {failureMessage(check.result) ?? "Check app permissions, the destination and the required fields."}
          </p>
        )}
      </div>
    </details>
  )
}
