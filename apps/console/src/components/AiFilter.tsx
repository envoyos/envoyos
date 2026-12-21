import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import type { filterRequest } from "@envoyos/protocol/Filters"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Atom } from "effect/reactivity"
import { useState } from "react"
import { useScreen } from "../hooks/useScreen.ts"
import { type Column, type Conditions, periods } from "../lib/collection.ts"
import { failureTag } from "../lib/failureMessage.ts"

const endpoint = EnvoyosApiClient.mutation("intelligence", "filters").pipe(Atom.setIdleTTL(0))
const suggest = Atom.fn<{ payload: typeof filterRequest.Type }>()((input, get) => get.setResult(endpoint, input)).pipe(
  Atom.setIdleTTL(0)
)

function previewRules(question: string, columns: Array<Column>): Conditions {
  const words = question.toLowerCase().split(/\W+/)
  return {
    any: words.includes("or"),
    rules: columns.flatMap((c) => {
      const values = (c.date ? periods : c.options).filter((v) => words.includes(v.toLowerCase()))
      return values.length ? [{ field: c.field, values, exclude: false }] : []
    })
  }
}

function normalize(input: Conditions, columns: Array<Column>): Conditions | undefined {
  const rules = []
  for (const rule of input.rules) {
    const column = columns.find((c) => c.field === rule.field)
    if (!column) return
    const values = []
    for (const item of rule.values) {
      const value = item.trim()
      if (!value) return
      if (column.date && /^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(value)) {
        const days = value.split("/")
        if (
          days[0]! > days[1]! ||
          days.some((day) => !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)
        ) return
        values.push(value)
        continue
      }
      const option = column.field === "text"
        ? value
        : (column.date ? periods : column.options).find((v) => v.toLowerCase() === value.toLowerCase())
      if (!option) return
      values.push(option)
    }
    rules.push({ ...rule, values })
  }
  return rules.length ? { any: input.any, rules } : undefined
}

/** @stability unstable */
export function AiFilter(
  { columns, change, close }: { columns: Array<Column>; change: (next: Conditions) => void; close: () => void }
) {
  const { operator } = useScreen()
  const [question, edit] = useState("")
  const [sample, setSample] = useState<Conditions>()
  const { result, submit } = useMutation({ registry: operator.runtime.registry, atom: suggest })
  const source = operator.preview ? sample : result._tag === "Success" ? result.value : undefined
  const next = source && normalize(source, columns)
  const error = failureTag(result)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!question.trim() || result.waiting) return
            if (next) {
              change(next)
              close()
              return
            }
            if (operator.preview) {
              setSample(previewRules(question, columns))
              return
            }
            submit({
              payload: {
                key: crypto.randomUUID(),
                question: question.trim(),
                fields: columns.map((c) => c.field),
                dates: columns.filter((c) => c.date).map((c) => c.field)
              }
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>AI filter</DialogTitle>
            <DialogDescription>
              Describe what to find. Only your question and field names go to the model.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <Input
              autoFocus
              aria-label="Describe filters"
              maxLength={500}
              placeholder="Show items from yesterday"
              value={question}
              disabled={result.waiting}
              onChange={(e) => {
                edit(e.target.value)
                setSample(undefined)
                operator.runtime.registry.set(suggest, Atom.Reset)
              }}
            />
            {result.waiting && (
              <Skeleton loading label="Generating filters">
                <div className="grid gap-2 rounded-lg bg-field p-3 text-xs">
                  <span>Replace current filters and match all</span>
                  <span>Matching filter</span>
                </div>
              </Skeleton>
            )}
            {!operator.preview && !result.waiting && result._tag === "Failure" && (
              <p role="alert">
                {error === "Malformed"
                  ? "The model returned unusable filters. Try a different description."
                  : "Couldn’t generate filters. Check the Console filter role in Profiles and its limit in Budgets."}
              </p>
            )}
            {!result.waiting && source && !next && (
              <p role="alert">No matching filter values. Try a different description.</p>
            )}
            {!result.waiting && next && (
              <div className="grid gap-2 rounded-lg bg-field p-3 text-xs">
                <span className="text-fg-muted">Replace current filters and match {next.any ? "any" : "all"}</span>
                {next.rules.map((rule) => (
                  <div key={rule.field} className="wrap-anywhere">
                    {columns.find((c) => c.field === rule.field)?.label} {rule.exclude ? "is not" : "is"}{" "}
                    {rule.values.join(", ")}
                  </div>
                ))}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md">Cancel</DialogClose>
            <Button type="submit" loading={result.waiting} disabled={!question.trim() || result.waiting}>
              {next ? "Apply filters" : "Generate filters"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
