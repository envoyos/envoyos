/**
 * Preview a proposed operation on the server without executing it.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Textarea } from "@envoyos/ui/textarea"
import { Option, Schema } from "effect"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { accessFailure } from "../../../lib/accessFailure.ts"
import { type Entry, humanize } from "../../../lib/records.ts"

const preview = Schema.Struct({
  operation: Schema.String,
  provider: Schema.String,
  target: Schema.String,
  inputFields: Schema.Array(Schema.String),
  approval: Schema.Boolean,
  dailyRemaining: Schema.NullOr(Schema.Number)
})

/** @internal */
export function OperationPreview({ binding }: { binding: Entry }) {
  const { operator } = useScreen()
  const operations = Array.isArray(binding.operations) ? binding.operations.map(String) : []
  const [operation, setOperation] = useState(operations[0] ?? "")
  const [value, setValue] = useState("{}")
  const [started, setStarted] = useState(false)
  const { submit, result } = useMutation(operator.command("previewOperation"))
  const input = Schema.decodeOption(Schema.fromJsonString(Schema.JsonObject))(value)
  const review = started && result._tag === "Success" && !result.waiting && Schema.is(preview)(result.value)
    ? result.value
    : undefined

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
          options={operations.map((id) => ({ id, name: humanize(id) }))}
          change={(name) => {
            setOperation(name)
            setStarted(false)
          }}
        />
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
              setStarted(false)
            }}
          />
        </label>
        <p role="status" className="-mt-2 min-h-4 text-xs text-danger">
          {Option.isNone(input) && "Enter a valid JSON object."}
        </p>
        <Button
          className="justify-self-start"
          loading={result.waiting}
          disabled={!operation || result.waiting || Option.isNone(input)}
          onClick={() => {
            if (Option.isNone(input)) {
              return
            }
            setStarted(true)
            const key = crypto.randomUUID()
            submit({
              key,
              value: "",
              row: {
                app: binding.app,
                binding: binding.id,
                revision: binding.revision,
                operation,
                key,
                input: input.value
              }
            })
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
        {started && result._tag === "Failure" && (
          <p role="alert" className="text-danger">
            {accessFailure(result) ?? "Check app permissions, the destination and the required fields."}
          </p>
        )}
      </div>
    </details>
  )
}
