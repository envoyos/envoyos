/**
 * Exercise one saved role with a public example and a per-request ceiling.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Schema } from "effect"
import { useMemo, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureDetail, failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { testModel } from "../atoms/roles.ts"
import { examplePrompts, modelTestForm, type TestMode } from "../model/modelTestForm.ts"

const testModes: ReadonlyArray<TestMode> = ["text", "structured", "embedding"]

function failure(reason: string | undefined, size: number | undefined, format: Format) {
  switch (reason) {
    case "Malformed":
      return size === undefined
        ? "The model returned an answer the gateway couldn’t read. Check the model ID and capabilities."
        : "The model didn’t return " + format.number(size) +
          "-dimension vectors. Change the vector size to the one the model returns, or choose another model."
    case "Invalid":
      return "The provider refused the request. Check the model ID and capabilities."
    case "Budget":
      return "The request exceeds your ceiling or a spending limit. Review budgets before trying again."
    case "Unpriced":
      return "Refresh the pricing on this profile first."
    case "Denied":
      return "Check the app’s grant, model permissions and provider key."
    case "Limited":
      return "The model is busy. Try again later."
    case "Unavailable":
      return "The model is unavailable. Check the provider connection and try again."
    default:
      return "The test did not finish. Check usage for a possible charge before trying again."
  }
}

/**
 * Tests one saved role with a public example request under a per-request spend ceiling.
 * @internal
 */
export function ModelTest({ app, role, model, modes, capped }: {
  app: string
  role: string
  model: typeof Profile.Type
  modes: ReadonlyArray<string>
  capped: boolean
}) {
  const { href } = useScreen()
  const [open, setOpen] = useState(false)

  const remote = model.provider !== "ollama"
  const mode = testModes.find((candidate) =>
    modes.includes(candidate) && model.modes.some((value) => value === candidate)
  )
  if (!mode) return null

  return (
    <div className="min-w-0 text-right text-xs text-fg-muted">
      {remote && !capped
        ? (
          <a className="underline" href={href("budgets") + "&app=" + encodeURIComponent(app)}>
            Set a test budget
          </a>
        )
        : <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Test model</Button>}
      {open && <ModelTestDialog app={app} role={role} model={model} mode={mode} close={() => setOpen(false)} />}
    </div>
  )
}

function ModelTestDialog({ app, role, model, mode, close }: {
  app: string
  role: string
  model: typeof Profile.Type
  mode: TestMode
  close: () => void
}) {
  const format = useFormat()
  const test = useWrite(testModel)

  const remote = model.provider !== "ollama"
  const [key, renew] = useState(() => crypto.randomUUID())
  const schema = useMemo(() => modelTestForm({ app, role, model, mode, key }), [app, role, model, mode, key])
  const form = useForm({
    defaultValues: { prompt: examplePrompts[mode], amount: "", consent: false },
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value, formApi }) =>
      test.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        // Each paid test needs its own authorization, and only a test that completed gets a new key.
        formApi.setFieldValue("consent", false)
        if (Exit.isSuccess(exit)) renew(crypto.randomUUID())
      })
  })
  const outcome = test.result._tag === "Success" ? test.result.value.report[0] : undefined
  const failed = !test.pending && test.result._tag !== "Initial" && !outcome?.success
  const detail = outcome && !outcome.success ? outcome.detail : failureDetail(test.result)

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !test.pending) close()
      }}
    >
      <DialogContent showClose={!test.pending}>
        <DialogHeader>
          <DialogTitle>Test {role}</DialogTitle>
          <DialogDescription>
            {mode === "embedding" ? "Embed" : "Send"} a prompt once to {providerLabel("model", model.provider)}, model
            {" "}
            {model.model}. No app data or fallback models are used.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid gap-3">
            <form.Field name="prompt">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel>Prompt</FieldLabel>
                  <Input
                    value={field.state.value}
                    disabled={test.pending}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            {remote && (
              <>
                <form.Field name="amount">
                  {(field) => (
                    <Field invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel>Maximum charge (USD)</FieldLabel>
                      <Input
                        value={field.state.value}
                        disabled={test.pending}
                        inputMode="decimal"
                        placeholder="0.50"
                        onChange={(event) => {
                          field.handleChange(event.target.value)
                          form.setFieldValue("consent", false)
                        }}
                      />
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
                <p className="text-xs text-fg-muted">
                  The gateway reserves the full context window at the profile’s rates. Actual usage is settled after the
                  response.
                </p>
                <form.Field name="consent">
                  {(field) => (
                    <label className="flex items-start gap-2">
                      <Checkbox
                        checked={field.state.value}
                        disabled={test.pending}
                        onCheckedChange={(value) => field.handleChange(value === true)}
                      />I authorize one paid test within this limit.
                    </label>
                  )}
                </form.Field>
              </>
            )}
            {!test.pending && outcome?.success && (
              <p role="status" className="flex flex-wrap justify-between gap-2">
                <span>
                  Model responded
                  {outcome.dimension !== undefined &&
                    " with " + format.number(outcome.dimension) + "-dimension vectors"}
                </span>
                <span className="tabular-nums">{format.money(outcome.cost ?? 0, { exact: true })}</span>
              </p>
            )}
            {failed && (
              <p role="alert">
                {failure(
                  outcome && !outcome.success ? outcome.reason : failureTag(test.result),
                  mode === "embedding" ? model.dimension : undefined,
                  format
                )}
                {detail && (
                  <span className="mt-1 block break-words text-xs text-fg-muted">Provider response: {detail}</span>
                )}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <form.Subscribe selector={(state) => state.values}>
              {(values) => (
                <Button
                  type="submit"
                  loading={test.pending}
                  disabled={test.pending || !Schema.decodeUnknownOption(schema)(values).pipe(Option.isSome)}
                >
                  Run test
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
