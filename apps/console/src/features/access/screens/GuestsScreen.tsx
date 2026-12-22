/**
 * Review guest invitations and long-running grants beside the affected member.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon, ClockIcon, UserPlusIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { guestsAtom } from "../atoms/access.ts"
import { GuestMenu } from "../components/AccessActions.tsx"
import { AccessList } from "../components/AccessList.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"
import { type Guest, guestState, isOngoing, needsReview } from "../model/access.ts"
import { guestList } from "../model/listings.ts"

function Member({ row }: { row: Guest }) {
  const format = useFormat()
  const now = Date.now()
  const state = guestState(row, now)
  const active = state === "Active"
  const review = needsReview(row, now)
  const initials = row.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()

  return (
    <div className="flex items-start gap-2 px-3 py-4 @min-[640px]:px-5">
      <details className="group min-w-0 flex-1">
        <summary className="focus-ring flex cursor-pointer list-none items-start gap-3 rounded-md @min-[700px]:items-center">
          <span
            aria-hidden="true"
            className={"grid size-9 shrink-0 place-items-center rounded-full text-xs font-medium " +
              (active ? "bg-accent-solid/15 text-accent" : "bg-field-2 text-fg-muted")}
          >
            {initials}
          </span>
          <span className="grid min-w-0 flex-1 items-center gap-x-4 gap-y-2 @min-[700px]:grid-cols-[minmax(10rem,1.3fr)_1fr_1fr_1fr]">
            <span className="grid gap-1">
              <span className="font-medium text-ink">{row.name}</span>
              <span className="text-xs text-fg-muted">{humanize(row.role)}</span>
            </span>
            <span className="min-w-0 text-xs">
              <AppLabel app={row.app} />
            </span>
            <span className="grid gap-1 text-xs">
              <StatusValue name={state} />
              {review && (
                <span className="flex items-center gap-1 text-warning-fg">
                  <ClockIcon size={13} />90+ days of access
                </span>
              )}
            </span>
            <span className="grid gap-1 text-xs">
              <span className="text-fg-muted">
                {row.guest === null ? "Accept by" : isOngoing(row.expires) ? "Duration" : "Access ends"}
              </span>
              <span>
                {row.guest === null
                  ? display("redeemUntil", row.redeemUntil, format)
                  : display("expires", row.expires, format)}
              </span>
            </span>
          </span>
          <ChevronRightIcon size={15} className="shrink-0 text-icon-muted group-open:rotate-90" />
        </summary>
        <div className="mt-4 grid gap-3 border-t border-hairline pt-3 text-xs @min-[600px]:pl-12">
          {row.workspace && (
            <span>
              Workspace <code className="ml-2 text-fg-muted">{row.workspace}</code>
            </span>
          )}
          {review && (
            <p className="text-warning-fg">
              This guest has had ongoing access for at least 90 days. Check whether they still need it.
            </p>
          )}
          {state === "Awaiting approval" && (
            <p>Ask the guest for the last six characters of their ID before you approve access.</p>
          )}
          {active && row.guest !== null && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-fg-muted">Guest ID</span>
              <Identifier value={row.guest} />
            </div>
          )}
          {row.actions.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-fg-muted">Permissions</span>
              {row.actions.map((action) => <code key={action} className="select-all">{action}</code>)}
            </div>
          )}
          <span className="text-fg-muted">Revision {row.revision}</span>
        </div>
      </details>
      <span className="mt-1.5 w-6 shrink-0">
        <GuestMenu guest={row} />
      </span>
    </div>
  )
}

/**
 * Keep the permission check and invitation actions in the member list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GuestsScreen() {
  const { view, href } = useScreen()

  return (
    <QueryState atom={guestsAtom(view.before)} name="members" pending={<AccessSkeleton />}>
      {(page) => (
        <AccessList
          listing={guestList}
          rows={page.items}
          next={page.next}
          label="Guest access"
          group={(row) => guestState(row, Date.now())}
          toolbar={
            <a className={buttonVariants()} href={href("applications")}>
              <UserPlusIcon size={15} />Invite from an app
            </a>
          }
        >
          {(row) => <Member row={row} />}
        </AccessList>
      )}
    </QueryState>
  )
}
