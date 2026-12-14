/**
 * Resolve an unknown provider charge without exposing a request body.
 * @stability unstable
 * @since 0.0.1
 */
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
import { Schema } from "effect"
import { useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry } from "../../../lib/records.ts"
import { microdollars, money, usd } from "../model/spend.ts"

/** @internal */
export function ChargeReview({ requests }: { requests: ReadonlyArray<Entry> }) {
  const { operator } = useScreen()
  const [selected, setSelected] = useState<Entry>()
  const [amount, setAmount] = useState("")
  const { submit, result } = useMutation(operator.command("settle"))
  const unresolved = requests.filter((row) =>
    row.cost === null && (row.state !== "running" || Number(row.started) + 660000 <= Date.now())
  )

  useSavedChange(result._tag === "Success" && !result.waiting, "Charge reconciled", () => setSelected(undefined))
  if (!unresolved.length && !selected) return null

  return (
    <details className="mt-3 rounded-lg border border-hairline p-3 text-xs">
      <summary className="cursor-pointer font-medium text-warning-fg">
        Pending reconciliation · {unresolved.length} recent
      </summary>
      <div className="mt-3 max-h-52 overflow-auto divide-y divide-hairline">
        {unresolved.map((row) => (
          <div key={String(row.id)} className="flex flex-wrap items-center gap-3 py-2">
            <span className="min-w-0 flex-1 truncate">{String(row.model)} · {display("started", row.started)}</span>
            <span className="tabular-nums text-fg-muted">{usd(Number(row.reserved))} held</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSelected(row)
                setAmount("")
              }}
            >
              Review
            </Button>
          </div>
        ))}
      </div>
      {selected && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !result.waiting) setSelected(undefined)
          }}
        >
          <DialogContent className="sm:w-[440px]" showClose={!result.waiting}>
            <DialogHeader>
              <DialogTitle>Reconcile charge</DialogTitle>
              <DialogDescription>
                Verify the final charge with the provider. Saving replaces the reservation and cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-3">
              <div className="grid gap-1 text-xs text-fg-muted">
                <span>
                  {String(selected.provider)} · {String(selected.model)} · {display("started", selected.started)}
                </span>
                <code className="wrap-anywhere">{String(selected.id)}</code>
              </div>
              <label className="grid gap-1.5">
                Verified cost (USD)
                <Input
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  aria-invalid={!!amount && !Schema.is(money)(amount)}
                />
              </label>
              {result._tag === "Failure" && (
                <p role="alert" className="text-danger">Check your owner session and refresh the request.</p>
              )}
            </DialogBody>
            <DialogFooter>
              <DialogClose disabled={result.waiting}>Cancel</DialogClose>
              <Button
                disabled={result.waiting || !Schema.is(money)(amount)}
                onClick={() =>
                  submit({ row: { id: selected.id, cost: microdollars(amount) }, value: "", key: crypto.randomUUID() })}
              >
                Confirm charge
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </details>
  )
}
