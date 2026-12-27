/**
 * Try the model of one task with an example prompt, up to a cost the owner sees first.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { CheckIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Schema } from "effect"
import { useMemo, useState } from "react"

import { useWrite } from "../../../hooks/useWrite.ts"
import { failureDetail, failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { testModel } from "../atoms/roles.ts"
import { examplePrompts, modelTestForm, testCeiling, type TestMode } from "../model/modelTestForm.ts"
import { ProviderName } from "./ProviderName.tsx"

const testModes: ReadonlyArray<TestMode> = ["text", "structured", "embedding"]

function failure(reason: string | undefined, size: number | undefined, format: Format) {
  switch (reason) {
    case "Malformed":
      return size === undefined
        ? "The answer was unreadable. Check the model’s ID and what it can do."
        : "The model didn’t return " + format.number(size) +
          "-dimension vectors. Change the vector size to the one the model returns, or choose another model."
    case "Invalid":
      return "The provider refused the prompt. Check the model’s ID and what it can do."
    case "Budget":
      return "This could cost more than you allow. Raise the amount under More options, or your budget."
    case "Unpriced":
      return "This model has no price yet. Set one in its options first."
    case "Denied":
      return "The provider or the app isn’t allowed. Check the app’s access and the provider key."
    case "Limited":
      return "The model is busy. Try again later."
    case "Unavailable":
      return "The model is unavailable. Test the provider key, then try again."
    default:
      return "The test did not finish. It may still cost something, so check Usage before you try again."
  }
}

/**
 * The button that tests the model of one task, and its dialog. A hosted model needs a limit that blocks first.
 * @internal
 */
export function ModelTest({ app, role, title, model, modes, capped }: {
  app: string
  role: string
  title: string
  model: typeof Profile.Type
  modes: ReadonlyArray<string>
  capped: boolean
}) {
  const [open, setOpen] = useState(false)

  const mode = testModes.find((candidate) =>
    modes.includes(candidate) && model.modes.some((value) => value === candidate)
  )
  if (!mode) return <span>Not possible for this kind of model</span>
  if (model.provider !== "ollama" && !capped) return <span>Set a limit first</span>

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Test model</Button>
      {open && (
        <ModelTestDialog
          app={app}
          role={role}
          title={title}
          model={model}
          mode={mode}
          close={() => setOpen(false)}
        />
      )}
    </>
  )
}

function ModelTestDialog({ app, role, title, model, mode, close }: {
  app: string
  role: string
  title: string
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
    defaultValues: { prompt: examplePrompts[mode], amount: testCeiling(model) },
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      test.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        // A retry after a lost answer keeps its key, so it is not charged twice.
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
      <DialogContent className="sm:w-[440px]" showClose={!test.pending}>
        <DialogHeader>
          <DialogTitle>Test {title.charAt(0).toLowerCase() + title.slice(1)}</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4">
            <ProviderName provider={model.provider}>{model.model}</ProviderName>
            <form.Field name="prompt">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel>{mode === "embedding" ? "Text" : "Prompt"}</FieldLabel>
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
              <Disclosure label="More options">
                <form.Field name="amount">
                  {(field) => (
                    <Field invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel>Most it may cost (USD)</FieldLabel>
                      <Input
                        value={field.state.value}
                        disabled={test.pending}
                        inputMode="decimal"
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
              </Disclosure>
            )}
            {!test.pending && outcome?.success && (
              <p
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-field px-3 py-2.5"
              >
                <span className="flex items-center gap-2">
                  <CheckIcon size={16} className="text-valid" />
                  {"It works" + (outcome.dimension === undefined
                    ? ""
                    : ", with vectors of " + format.number(outcome.dimension) + " numbers")}
                </span>
                <span className="text-fg-muted tabular-nums">{format.money(outcome.cost ?? 0, { exact: true })}</span>
              </p>
            )}
            {failed && (
              <p role="alert" className="text-danger-fg">
                {failure(
                  outcome && !outcome.success ? outcome.reason : failureTag(test.result),
                  mode === "embedding" ? model.dimension : undefined,
                  format
                )}
                {detail && (
                  <span className="mt-1 block text-xs break-words text-fg-muted">The provider said: {detail}</span>
                )}
              </p>
            )}
          </DialogBody>
          <DialogFooter className="items-center">
            <form.Subscribe selector={(state) => state.values}>
              {(values) => (
                <>
                  <p className="mr-auto text-xs text-fg-muted">
                    {remote
                      ? "Sends one prompt. Costs " + format.money(Number(values.amount) * 1_000_000 || 0) + " at most."
                      : "Runs on your server for free."}
                  </p>
                  <Button
                    type="submit"
                    loading={test.pending}
                    disabled={test.pending || !Schema.decodeUnknownOption(schema)(values).pipe(Option.isSome)}
                  >
                    Run test
                  </Button>
                </>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
