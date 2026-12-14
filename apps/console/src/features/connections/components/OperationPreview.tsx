/**
 * Preview a proposed operation on the server without executing it.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Option, Schema } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { accessFailure } from "../../../lib/accessFailure.ts"
import type { Entry } from "../../../lib/records.ts"
import { Choice } from "./Choice.tsx"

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
    <details className="mb-4 rounded-lg border border-hairline p-4">
      <summary className="cursor-pointer font-medium">Preview request</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-xs text-fg-muted">
          Checks access and input fields on the server. No request is sent to the provider. Use example values only.
        </p>
        <Choice
          label="Operation"
          value={operation}
          options={operations}
          change={(name) => {
            setOperation(name)
            setStarted(false)
          }}
        />
        <label className="grid gap-1.5">
          Example input · JSON
          <textarea
            spellCheck={false}
            className="focus-ring min-h-24 rounded-md border border-hairline bg-field p-2 font-mono text-xs"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setStarted(false)
            }}
          />
        </label>
        {Option.isNone(input) && <p role="alert">Enter a valid JSON object.</p>}
        <Button
          className="justify-self-start"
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
          <div role="status" className="grid gap-1 rounded-md bg-panel p-3 text-xs">
            <strong>{review.operation} · {review.target}</strong>
            <span>
              {review.approval ? "Owner approval required" : "No approval required"} ·{" "}
              {review.dailyRemaining === null ? "No daily cap" : review.dailyRemaining + " calls remaining"}
            </span>
            <span>Input fields · {review.inputFields.join(", ") || "None"}</span>
          </div>
        )}
        {started && result._tag === "Failure" && (
          <p role="alert" className="text-danger">
            {accessFailure(result) ?? "Request rejected. Check access, destination and required fields."}
          </p>
        )}
      </div>
    </details>
  )
}
