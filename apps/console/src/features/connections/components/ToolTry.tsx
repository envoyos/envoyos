/**
 * Fill in one tool call, check it without contacting the service, or run it.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Textarea } from "@envoyos/ui/textarea"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { operationsAtom, previewOperation, runTool } from "../atoms/tools.ts"
import type { Binding } from "../model/binding.ts"
import { ToolFields } from "./ToolFields.tsx"

const readInput = Schema.decodeOption(Schema.fromJsonString(Schema.JsonObject))

const pretty = (value: unknown) => JSON.stringify(value, null, 2)

/**
 * One call through `binding`. `operation` starts with a tool chosen. A failed run keeps its request ID, so trying again
 * never sends it twice. Key the component by the grant's revision, so a changed grant starts over.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolTry({ binding, operation: initial }: { binding: Binding; operation?: string | undefined }) {
  const { href } = useScreen()
  const catalog = Option.getOrElse(AsyncResult.value(useAtomValue(operationsAtom)), () => [])
  const run = useWrite(runTool(binding.id))
  const check = useWrite(previewOperation(binding.id))
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [operation, setOperation] = useState(initial ?? binding.operations[0] ?? "")
  const [value, setValue] = useState("{}")
  const [last, setLast] = useState<"check" | "run">()

  const input = readInput(value)
  const asks = catalog.find((item) => item.name === operation)?.approval ?? true
  const checked = last === "check" && AsyncResult.isSuccess(check.result) && !check.pending
    ? check.result.value
    : undefined
  const done = last === "run" && AsyncResult.isSuccess(run.result) && !run.pending ? run.result.value : undefined

  // Other input is another request, so it gets its own ID.
  function edit(next: string) {
    setValue(next)
    setKey(crypto.randomUUID())
    setLast(undefined)
  }

  function send(action: "check" | "run") {
    if (Option.isNone(input)) return

    setLast(action)
    const request = { app: binding.app, call: { revision: binding.revision, operation, key, input: input.value } }
    void (action === "check" ? check : run).submit(request)
  }

  return (
    <div className="grid min-w-0 gap-4 text-[13px]">
      {(!initial || !binding.operations.includes(initial)) && (
        <Choice
          label="Tool"
          value={operation}
          options={binding.operations.map((id) => ({
            id,
            name: catalog.find((item) => item.name === id)?.description || id
          }))}
          change={(name) => {
            setOperation(name)
            edit("{}")
          }}
        />
      )}
      {operation && (
        <ToolFields
          key={operation}
          name={operation}
          value={Option.getOrUndefined(input) ?? {}}
          change={(next) => edit(pretty(next))}
        >
          {(nested) => (
            <Disclosure key={String(nested)} label="As JSON" defaultOpen={nested}>
              <Field invalid={Option.isNone(input)}>
                <FieldLabel className="sr-only">Input as JSON</FieldLabel>
                <Textarea
                  autoResize={false}
                  spellCheck={false}
                  className="min-h-24 font-mono text-xs"
                  value={value}
                  onChange={(event) => edit(event.target.value)}
                />
                {Option.isNone(input) && <FieldError role="alert">Enter a JSON object, such as {"{}"}.</FieldError>}
              </Field>
            </Disclosure>
          )}
        </ToolFields>
      )}
      {checked && (
        <Alert tone="success" announce>
          {checked.approval ? "This is allowed. It asks you before it runs." : "This is allowed and runs by itself."}
          {checked.dailyRemaining !== null && " " + checked.dailyRemaining + " left today."}
        </Alert>
      )}
      {done && (
        <>
          <Alert
            tone={done.state === "completed" ? "success" : "neutral"}
            announce
            action={
              <a
                className={buttonVariants({ size: "sm", variant: "secondary" })}
                href={href("executions", done.id)}
              >
                {done.state === "pending" ? "Review it" : "Open request"}
              </a>
            }
          >
            {done.state === "completed" ? "Done." : done.state === "pending"
              ? "Waiting for your OK."
              : "The service hasn’t confirmed this yet."}
          </Alert>
          {done.data !== null && (
            <pre
              aria-label="Result"
              className="max-h-60 overflow-auto rounded-lg bg-field p-3 text-xs whitespace-pre-wrap wrap-anywhere"
            >
              {pretty(done.data)}
            </pre>
          )}
        </>
      )}
      {last === "check" && check.message() && <p role="alert" className="text-danger-fg">{check.message()}</p>}
      {last === "run" && run.message() && (
        <p role="alert" className="text-danger-fg">{run.message()} Trying again never sends it twice.</p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={check.pending}
          disabled={!operation || check.pending || run.pending || Option.isNone(input)}
          onClick={() => send("check")}
        >
          Check
        </Button>
        <Button
          type="button"
          size="sm"
          loading={run.pending}
          disabled={!operation || check.pending || run.pending || !!done || Option.isNone(input)}
          onClick={() => send("run")}
        >
          {asks ? "Ask to run" : "Run"}
        </Button>
      </div>
    </div>
  )
}
