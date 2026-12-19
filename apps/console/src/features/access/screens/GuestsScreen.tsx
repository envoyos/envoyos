/**
 * Review guest invitations and long-running grants beside the affected member.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { buttonVariants } from "@envoyos/ui/button"
import { ChevronRightIcon, ClockIcon, UserPlusIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"

import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry, humanize, state, title } from "../../../lib/records.ts"
import { RowActions } from "../../intelligence/components/RowActions.tsx"
import { AccessList } from "../components/AccessList.tsx"

function Member({ row }: { row: Entry }) {
  const active = state(row) === "Active"
  const review = active && row.expires === 253402300799999 && typeof row.createdAt === "number" &&
    row.createdAt <= Date.now() - 90 * 86400000
  const initials = title(row).split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()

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
              <span className="font-medium text-ink">{title(row)}</span>
              <span className="text-xs text-fg-muted">{humanize(String(row.role))}</span>
            </span>
            <span className="min-w-0 text-xs">
              <AppLabel app={String(row.app)} />
            </span>
            <span className="grid gap-1 text-xs">
              <Status row={row} />
              {review && (
                <span className="flex items-center gap-1 text-warning-fg">
                  <ClockIcon size={13} />90+ days of access
                </span>
              )}
            </span>
            <span className="grid gap-1 text-xs">
              <span className="text-fg-muted">
                {row.guest == null ? "Accept by" : row.expires === 253402300799999 ? "Duration" : "Access ends"}
              </span>
              <span>
                {row.guest == null ? display("redeemUntil", row.redeemUntil) : display("expires", row.expires)}
              </span>
            </span>
          </span>
          <ChevronRightIcon size={15} className="shrink-0 text-icon-muted group-open:rotate-90" />
        </summary>
        <div className="mt-4 grid gap-3 border-t border-hairline pt-3 text-xs @min-[600px]:pl-12">
          {typeof row.workspace === "string" && (
            <span>
              Workspace <code className="ml-2 text-fg-muted">{row.workspace}</code>
            </span>
          )}
          {review && (
            <p className="text-warning-fg">
              This guest has had ongoing access for at least 90 days. Check whether they still need it.
            </p>
          )}
          {state(row) === "Awaiting approval" && (
            <p>Ask the guest for the last six characters of their ID before you approve access.</p>
          )}
          {active && typeof row.guest === "string" && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-fg-muted">Guest ID</span>
              <Identifier value={row.guest} />
            </div>
          )}
          {Array.isArray(row.actions) && row.actions.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-fg-muted">Permissions</span>
              {row.actions.map((action) => <code key={String(action)} className="select-all">{String(action)}</code>)}
            </div>
          )}
          {typeof row.revision === "number" && <span className="text-fg-muted">Revision {row.revision}</span>}
        </div>
      </details>
      <span className="mt-1.5 w-6 shrink-0">
        <RowActions row={row} />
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
  const { rows, href } = useScreen()
  const members = rows.map((row) => state(row) === "Active" ? { ...row, guestId: row.guest } : row)

  return (
    <AccessList
      rows={members}
      label="Guest access"
      group={state}
      toolbar={
        <a className={buttonVariants()} href={href("applications")}>
          <UserPlusIcon size={15} />Invite from an app
        </a>
      }
    >
      {(row) => <Member row={row} />}
    </AccessList>
  )
}
