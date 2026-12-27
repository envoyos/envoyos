/**
 * A member's name in the list, which opens what they can do.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"

import { StatusValue } from "../../../components/Status.tsx"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { type Guest, guestState, needsReview } from "../model/access.ts"

/**
 * The name button and the dialog with the member's app, permissions and dates.
 * @internal
 */
export function GuestName({ guest }: { guest: Guest }) {
  const format = useFormat()
  const now = Date.now()
  const state = guestState(guest, now)
  const initials = guest.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()

  return (
    <Dialog>
      <DialogTrigger
        render={
          <button
            type="button"
            className="focus-ring flex max-w-full min-w-0 items-center gap-2.5 rounded-md text-[13px] font-medium hover:underline"
          />
        }
      >
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-full bg-field-2 text-[10px] text-fg-muted"
        >
          {initials}
        </span>
        <span className="truncate">{guest.name}</span>
      </DialogTrigger>
      <DialogContent className="whitespace-normal w-[min(440px,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>{guest.name}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-3 text-[13px] [&_dd]:wrap-anywhere [&_dt]:text-fg-muted">
            <dt>Status</dt>
            <dd>
              <StatusValue name={state} />
            </dd>
            <dt>App</dt>
            <dd>{guest.app === "*" ? "All apps" : <AppLabel app={guest.app} />}</dd>
            <dt>Role</dt>
            <dd>{humanize(guest.role)}</dd>
            {guest.workspace && (
              <>
                <dt>Shared space</dt>
                <dd>{guest.workspace}</dd>
              </>
            )}
            {guest.actions.length > 0 && (
              <>
                <dt>Can do</dt>
                <dd>{guest.actions.map(humanize).join(", ")}</dd>
              </>
            )}
            {guest.createdAt !== null && (
              <>
                <dt>Invited</dt>
                <dd>{display("createdAt", guest.createdAt, format)}</dd>
              </>
            )}
            <dt>{guest.guest === null ? "Accept by" : "Access ends"}</dt>
            <dd>
              {guest.guest === null
                ? display("redeemUntil", guest.redeemUntil, format)
                : display("expires", guest.expires, format)}
            </dd>
            {guest.guest !== null && (
              <>
                <dt>Member ID</dt>
                <dd>
                  <Identifier value={guest.guest} />
                </dd>
              </>
            )}
          </dl>
          {needsReview(guest, now) && (
            <p className="mt-4 text-xs text-warning-fg">
              They have had access for 90 days or more. Remove it if they no longer need it.
            </p>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
