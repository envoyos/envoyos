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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { CircleAlert } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { InputAddon, InputGroup, InputGroupInput } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Schema } from "effect"
import { useId, useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry } from "../../../lib/records.ts"
import { providerName } from "../model/providerName.ts"
import { microdollars, money, usd } from "../model/spend.ts"

/** @internal */
export function ChargeReview({ requests }: { requests: ReadonlyArray<Entry> }) {
  const { operator } = useScreen()
  const [selected, setSelected] = useState<Entry>()
  const [amount, setAmount] = useState("")
  const amountId = useId()
  const valid = Schema.is(money)(amount)
  const { submit, result } = useMutation(operator.command("settle"))
  const unresolved = requests.filter((row) =>
    row.cost === null && (row.state !== "running" || Number(row.started) + 660000 <= Date.now())
  )

  useSavedChange(result._tag === "Success" && !result.waiting, "Charge confirmed", () => setSelected(undefined))
  if (!unresolved.length && !selected) return null

  function review(row: Entry) {
    setSelected(row)
    setAmount("")
  }

  const label = unresolved.length + (unresolved.length === 1 ? " pending charge" : " pending charges")
  const reserved = unresolved.reduce((sum, row) => sum + Number(row.reserved), 0)

  return (
    <>
      {unresolved.length > 0 && (
        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-hairline bg-panel/40 px-4 py-3">
          <CircleAlert size={16} className="shrink-0 text-warning-fg" />
          <div className="mr-auto flex min-w-0 flex-col gap-x-3 gap-y-0.5 @min-[520px]:flex-row @min-[520px]:items-baseline">
            <span className="font-medium">{label}</span>
            <span className="text-xs text-fg-muted tabular-nums">{usd(reserved)} reserved</span>
          </div>
          {unresolved.length === 1 ?
            (
              <Button
                variant="secondary"
                size="sm"
                aria-label={"Review " + label}
                onClick={() => review(unresolved[0]!)}
              >
                Review
              </Button>
            ) :
            (
              <DropdownMenu>
                <DropdownMenuTrigger variant="secondary" size="sm" aria-label={"Review " + label}>
                  Review
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {unresolved.map((row) => (
                    <DropdownMenuItem key={String(row.id)} onSelect={() => review(row)}>
                      <span className="mr-auto grid min-w-0 gap-1 wrap-anywhere">
                        <span>{String(row.model)}</span>
                        <span className="text-xs text-fg-muted">{display("started", row.started)}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums">{usd(Number(row.reserved))} held</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
        </div>
      )}
      {selected && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !result.waiting) setSelected(undefined)
          }}
        >
          <DialogContent initialFocus="content" className="sm:w-[440px]" showClose={!result.waiting}>
            <DialogHeader>
              <DialogTitle>Review charge</DialogTitle>
            </DialogHeader>
            <DialogBody className="grid grid-cols-1 gap-4">
              <div className="divide-y divide-hairline rounded-xl border border-hairline bg-panel/40">
                <div className="flex items-center gap-3 p-3">
                  <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-field">
                    <ProviderMark provider={String(selected.provider)} />
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <span className="font-medium wrap-anywhere">{String(selected.model)}</span>
                    <span className="flex flex-wrap gap-x-2 text-xs text-fg-muted">
                      <span>{providerName(String(selected.provider))}</span>
                      <span>{display("started", selected.started)}</span>
                    </span>
                  </div>
                </div>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-2.5 text-xs">
                  <dt className="text-fg-muted">Request ID</dt>
                  <dd className="min-w-0 text-right">
                    <Identifier value={String(selected.id)} />
                  </dd>
                  <dt className="text-fg-muted">Reserved</dt>
                  <dd className="text-right text-[13px] font-medium tabular-nums">{usd(Number(selected.reserved))}</dd>
                </dl>
              </div>
              <div className="grid gap-2">
                <label htmlFor={amountId} className="font-medium">Verified cost</label>
                <InputGroup className="h-10">
                  <InputAddon aria-hidden="true">$</InputAddon>
                  <InputGroupInput
                    id={amountId}
                    aria-label="Verified cost (USD)"
                    className="tabular-nums"
                    inputMode="decimal"
                    placeholder="0.00"
                    disabled={result.waiting}
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    aria-invalid={!!amount && !valid}
                    aria-describedby={amount && !valid ? amountId + "-error" : undefined}
                  />
                  <InputAddon aria-hidden="true" className="text-xs">USD</InputAddon>
                </InputGroup>
                {amount && !valid && (
                  <p id={amountId + "-error"} className="text-xs text-danger">
                    Enter $0 to $1,000,000 with up to 6 decimal places.
                  </p>
                )}
                <DialogDescription className="text-xs leading-5">
                  Enter the provider’s final cost. Confirming permanently replaces the reserved amount.
                </DialogDescription>
              </div>
              {result._tag === "Failure" && (
                <p role="alert" className="text-danger">
                  Couldn’t confirm this charge. Refresh the request and try again.
                </p>
              )}
            </DialogBody>
            <DialogFooter className="flex-row justify-end border-t border-hairline py-4">
              <DialogClose disabled={result.waiting}>Cancel</DialogClose>
              <Button
                size="lg"
                loading={result.waiting}
                disabled={result.waiting || !valid}
                onClick={() =>
                  submit({ row: { id: selected.id, cost: microdollars(amount) }, value: "", key: crypto.randomUUID() })}
              >
                Confirm charge
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
