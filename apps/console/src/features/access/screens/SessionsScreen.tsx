/**
 * Show when the owner verified each session and when that access ends.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRightIcon, ClockIcon, SessionIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { sessionsAtom } from "../atoms/access.ts"
import { AccessList } from "../components/AccessList.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"
import { sessionList } from "../model/listings.ts"

/**
 * Distinguish sessions without guessing which client signed in.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SessionsScreen() {
  const format = useFormat()
  const { view, href } = useScreen()

  return (
    <QueryState atom={sessionsAtom(view.before)} name="sessions" pending={<AccessSkeleton />}>
      {(page) => (
        <AccessList
          listing={sessionList}
          label="Signed-in sessions"
          rows={page.items}
          next={page.next}
          toolbar={
            <a href={href("audit")} className="focus-ring inline-flex items-center gap-1 hover:text-ink">
              Audit log <ArrowUpRightIcon size={14} />
            </a>
          }
        >
          {(row) => (
            <article className="grid items-center gap-5 p-5 @min-[740px]:grid-cols-[1fr_1.6fr]">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-solid/10 text-accent">
                  <SessionIcon size={21} />
                </span>
                <div className="grid min-w-0 gap-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="font-medium text-ink">{humanize(row.kind)} session</h3>
                    <span className="text-xs">
                      <StatusValue name={row.expires < Date.now() ? "Expired" : "Active"} />
                    </span>
                  </div>
                  <span className="min-w-0 text-fg-muted">
                    <Identifier value={row.id} />
                  </span>
                </div>
              </div>
              <dl className="grid gap-4 rounded-lg bg-panel/60 p-4 @min-[460px]:grid-cols-2">
                <div className="grid gap-1.5">
                  <dt className="flex items-center gap-1.5 text-xs text-fg-muted">
                    <ShieldCheckIcon size={15} className="text-valid-solid" />Last verified
                  </dt>
                  <dd className="tabular-nums">{display("verified", row.verified, format)}</dd>
                </div>
                <div className="grid gap-1.5">
                  <dt className="flex items-center gap-1.5 text-xs text-fg-muted">
                    <ClockIcon size={15} />Expires
                  </dt>
                  <dd className="tabular-nums">{display("expires", row.expires, format)}</dd>
                </div>
              </dl>
            </article>
          )}
        </AccessList>
      )}
    </QueryState>
  )
}
