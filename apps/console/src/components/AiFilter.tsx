/**
 * Turn a question in plain words into list filters, checked against the list's columns before they apply.
 * @stability unstable
 * @since 0.0.1
 */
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
import { useState } from "react"

import { suggestFilters } from "../atoms/filterSuggestion.ts"
import { useWrite } from "../hooks/useWrite.ts"
import { type Conditions, type Facts, periods } from "../lib/collection.ts"
import { failureMessage, failureTag } from "../lib/failureMessage.ts"

function normalize(input: Conditions, columns: ReadonlyArray<Facts>): Conditions | undefined {
  const rules = []
  for (const rule of input.rules) {
    const column = columns.find((item) => item.id === rule.field)
    if (!column) return

    const values = []
    for (const item of rule.values) {
      const value = item.trim()
      if (!value) return
      if (column.date && /^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(value)) {
        const days = value.split("/")
        if (
          days[0] > days[1] ||
          days.some((day) => !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)
        ) return
        values.push(value)
        continue
      }
      const option = column.id === "text"
        ? value
        : (column.date ? periods : column.options).find((option) => option.toLowerCase() === value.toLowerCase())
      if (!option) return

      values.push(option)
    }
    rules.push({ ...rule, values })
  }

  return rules.length ? { any: input.any, rules } : undefined
}

// Only a role or budget refusal is fixed by setup, so the other failures keep their own message.
function aiFilterFailure(result: Parameters<typeof failureTag>[0]) {
  switch (failureTag(result)) {
    case "Malformed":
      return "The model returned unusable filters. Try a different description."
    case "Forbidden":
      return "Couldn’t generate filters. Choose a model for Console filter under AI, App tasks, then try again."
    case "Budget":
      return "Couldn’t generate filters. An AI budget blocked the Console filter. Review its limit in Budgets."
    default:
      return failureMessage(result) ?? "Couldn’t generate filters. Check your connection and try again."
  }
}

/**
 * A dialog that asks for filters in plain words and applies the suggestion once it names only known columns and values.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AiFilter(
  { columns, change, close }: { columns: ReadonlyArray<Facts>; change: (next: Conditions) => void; close: () => void }
) {
  const [question, edit] = useState("")
  const { result, submit, reset } = useWrite(suggestFilters)
  const source = result._tag === "Success" ? result.value : undefined
  const next = source && normalize(source, columns)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!question.trim() || result.waiting) return
            if (next) {
              change(next)
              close()

              return
            }
            void submit({
              key: crypto.randomUUID(),
              question: question.trim(),
              fields: columns.map((item) => item.id),
              dates: columns.filter((item) => item.date).map((item) => item.id)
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
              onChange={(event) => {
                edit(event.target.value)
                reset()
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
            {!result.waiting && result._tag === "Failure" && (
              <p role="alert">
                {aiFilterFailure(result)}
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
                    {columns.find((item) => item.id === rule.field)?.label} {rule.exclude ? "is not" : "is"}{" "}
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
