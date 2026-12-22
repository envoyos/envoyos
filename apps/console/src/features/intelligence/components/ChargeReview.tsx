/**
 * Resolve an unknown provider charge without exposing a request body.
 * @stability unstable
 * @since 0.0.1
 */
import type { RequestRecord } from "@envoyos/protocol/AIBudgets"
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
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { CircleAlert } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { InputAddon, InputGroup, InputGroupInput } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { display } from "../../../lib/displayValue.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { settleCharge } from "../atoms/usage.ts"
import { chargeReviewForm } from "../model/chargeReviewForm.ts"

type Request = typeof RequestRecord.Type

// The server accepts a review of a running request only after its maximum timeout, eleven minutes.
const settleAfter = 660000

/**
 * Pending charges among `requests`, with a review dialog for each.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ChargeReview({ requests }: { requests: ReadonlyArray<Request> }) {
  const format = useFormat()
  const [selected, setSelected] = useState<Request>()
  const unresolved = requests.filter((row) =>
    row.cost === null && (row.state !== "running" || row.started + settleAfter <= Date.now())
  )

  if (!unresolved.length && !selected) return null

  const label = unresolved.length + (unresolved.length === 1 ? " pending charge" : " pending charges")
  const reserved = unresolved.reduce((sum, row) => sum + row.reserved, 0)

  return (
    <>
      {unresolved.length > 0 && (
        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-hairline bg-panel/40 px-4 py-3">
          <CircleAlert size={16} className="shrink-0 text-warning-fg" />
          <div className="mr-auto flex min-w-0 flex-col gap-x-3 gap-y-0.5 @min-[520px]:flex-row @min-[520px]:items-baseline">
            <span className="font-medium">{label}</span>
            <span className="text-xs text-fg-muted tabular-nums">
              {format.money(reserved, { exact: true })} reserved
            </span>
          </div>
          {unresolved.length === 1 ?
            (
              <Button
                variant="secondary"
                size="sm"
                aria-label={"Review " + label}
                onClick={() => setSelected(unresolved[0]!)}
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
                    <DropdownMenuItem key={row.id} onSelect={() => setSelected(row)}>
                      <span className="mr-auto grid min-w-0 gap-1 wrap-anywhere">
                        <span>{row.model}</span>
                        <span className="text-xs text-fg-muted">{display("started", row.started)}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums">
                        {format.money(row.reserved, { exact: true })} held
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
        </div>
      )}
      {selected && <ChargeDialog request={selected} close={() => setSelected(undefined)} />}
    </>
  )
}

function ChargeDialog({ request, close }: { request: Request; close: () => void }) {
  const { notify } = useScreen()
  const format = useFormat()
  const settle = useWrite(settleCharge(request.id))
  const form = useForm({
    defaultValues: { cost: "" },
    validators: { onChange: Schema.toStandardSchemaV1(chargeReviewForm) },
    onSubmit: ({ value }) =>
      settle.submit(Schema.decodeSync(chargeReviewForm)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return
        notify("Charge confirmed")
        close()
      })
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !settle.pending) close()
      }}
    >
      <DialogContent initialFocus="content" className="sm:w-[440px]" showClose={!settle.pending}>
        <DialogHeader>
          <DialogTitle>Review charge</DialogTitle>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4">
            <div className="divide-y divide-hairline rounded-xl border border-hairline bg-panel/40">
              <div className="flex items-center gap-3 p-3">
                <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-field">
                  <ProviderMark provider={request.provider} />
                </div>
                <div className="grid min-w-0 gap-1">
                  <span className="font-medium wrap-anywhere">{request.model}</span>
                  <span className="flex flex-wrap gap-x-2 text-xs text-fg-muted">
                    <span>{providerLabel("model", request.provider)}</span>
                    <span>{display("started", request.started)}</span>
                  </span>
                </div>
              </div>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-2.5 text-xs">
                <dt className="text-fg-muted">Request ID</dt>
                <dd className="min-w-0 text-right">
                  <Identifier value={request.id} />
                </dd>
                <dt className="text-fg-muted">Reserved</dt>
                <dd className="text-right text-[13px] font-medium tabular-nums">
                  {format.money(request.reserved, { exact: true })}
                </dd>
              </dl>
            </div>
            <form.Field name="cost">
              {(field) => (
                <Field className="grid gap-2" invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel className="font-medium">Verified cost</FieldLabel>
                  <InputGroup className="h-10">
                    <InputAddon aria-hidden="true">$</InputAddon>
                    <InputGroupInput
                      aria-label="Verified cost (USD)"
                      className="tabular-nums"
                      inputMode="decimal"
                      placeholder="0.00"
                      disabled={settle.pending}
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                    <InputAddon aria-hidden="true" className="text-xs">USD</InputAddon>
                  </InputGroup>
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                  <DialogDescription className="text-xs leading-5">
                    Enter the provider’s final cost. Confirming permanently replaces the reserved amount.
                  </DialogDescription>
                </Field>
              )}
            </form.Field>
            {settle.failure && (
              <p role="alert" className="text-danger">
                {failureMessage(settle.result) ?? "Couldn’t confirm this charge. Refresh the request and try again."}
              </p>
            )}
          </DialogBody>
          <DialogFooter className="flex-row justify-end border-t border-hairline py-4">
            <DialogClose disabled={settle.pending}>Cancel</DialogClose>
            <form.Subscribe selector={(state) => state.canSubmit}>
              {(canSubmit) => (
                <Button type="submit" size="lg" loading={settle.pending} disabled={settle.pending || !canSubmit}>
                  Confirm charge
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
