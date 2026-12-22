/**
 * Owner review of individual grants. Resource content stays with the source app.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import {
  ArrowUpRightIcon,
  FileTextIcon,
  FolderIcon,
  GlobeIcon,
  LinkIcon,
  LockIcon,
  UploadIcon,
  UserRoundIcon
} from "@envoyos/ui/icons"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { QueryState } from "../../../components/QueryState.tsx"
import { ActivityPanel } from "../../../components/RelatedActivity.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { auditAtom, sharesAtom } from "../atoms/access.ts"
import { RevokeShareButton, ShareMenu } from "../components/AccessActions.tsx"
import { AccessList } from "../components/AccessList.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"
import type { Share } from "../model/access.ts"
import { shareTerms } from "../model/shares.ts"

// Terms and identifiers only. Share rows carry no secrets, and the list keeps it that way for new fields too.
const shownProperties = [
  "app",
  "resourceName",
  "resourceId",
  "publishedRevision",
  "actions",
  "uses",
  "limit",
  "maxFiles",
  "maxBytes",
  "createdAt",
  "expires"
] as const

function ShareActivity({ share }: { share: Share }) {
  const { href } = useScreen()
  const audit = auditAtom("")
  const result = useAtomValue(audit)
  const retry = useAtomRefresh(audit)
  const records = Option.getOrUndefined(AsyncResult.value(result))?.items ?? []

  return (
    <ActivityPanel
      page="audit"
      href={href}
      loading={AsyncResult.isInitial(result)}
      failed={AsyncResult.isFailure(result)}
      rows={records.filter((record) => record.target === share.id)}
      retry={retry}
      id="related-shares-audit"
    />
  )
}

function ShareReview({ row }: { row: Share }) {
  const { scope, recipient } = shareTerms(row)
  const status = row.status

  return (
    <section className="grid gap-3 text-sm">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 wrap-anywhere">
        <dt className="text-fg-muted">Shared with</dt>
        <dd>{recipient}</dd>
        <dt className="text-fg-muted">Scope</dt>
        <dd>{scope}</dd>
      </dl>
      {status === "Unavailable" && (
        <p className="text-warning-fg">
          Check the guest’s access and the app. If the app changed, revoke the share and create a new one in the app.
        </p>
      )}
      {status === "Limit reached" && (
        <p className="text-warning-fg">
          No more recipients can open this link. Revoke the share to end existing viewer sessions.
        </p>
      )}
      {status === "Active" && row.live && <p className="text-fg-muted">Recipients can see later edits to this item.</p>}
      <div>
        <RevokeShareButton share={row} />
      </div>
      <ShareActivity share={row} />
    </section>
  )
}

/**
 * Show grant status separately from the content check performed at redemption.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SharesScreen() {
  const { view, href } = useScreen()

  return (
    <QueryState atom={sharesAtom(view.before)} name="shares" pending={<AccessSkeleton />}>
      {(page) => {
        const selected = page.items.find(({ id }) => id === view.id)

        return (
          <AccessList
            label="Shared items"
            rows={page.items}
            next={page.next}
            selected={selected}
            properties={shownProperties}
            group={(row) => row.status}
            inspector={selected && <ShareReview row={selected} />}
            toolbar={
              <a className="focus-ring inline-flex items-center gap-1 hover:text-ink" href={href("guests")}>
                Members <ArrowUpRightIcon size={14} />
              </a>
            }
          >
            {(row) => {
              const { access, recipient } = shareTerms(row)
              const Icon = row.resource === "drop"
                ? UploadIcon
                : row.resource === "document"
                ? FileTextIcon
                : FolderIcon
              const Audience = row.audience === "guest"
                ? UserRoundIcon
                : row.audience === "public"
                ? GlobeIcon
                : row.passphraseRequired
                ? LockIcon
                : LinkIcon

              return (
                <div className="flex items-start gap-2 px-3 py-4 hover:bg-hover focus-within:bg-hover @min-[720px]:px-5">
                  <a
                    className="focus-ring grid min-w-0 flex-1 items-center gap-3 rounded-md @min-[720px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_7rem_10rem]"
                    aria-label={row.name}
                    data-record=""
                    href={href("shares", row.id)}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-field text-icon">
                        <Icon size={18} />
                      </span>
                      <span className="grid gap-1">
                        <span className="font-medium text-ink">{row.name}</span>
                        <span className="text-xs text-fg-muted">
                          <AppLabel app={row.app} />
                        </span>
                      </span>
                    </span>
                    <span className="grid gap-1 text-xs">
                      <span className="flex items-center gap-1.5">
                        <Audience size={14} />
                        {row.audience === "guest" ? "Invited guest" : recipient}
                      </span>
                      <span className="text-fg-muted">{humanize(access)}</span>
                    </span>
                    <span className="grid gap-1 text-xs tabular-nums">
                      {row.limit !== null ?
                        (
                          <>
                            <span>{row.uses} of {row.limit} visits</span>
                            <span
                              aria-hidden="true"
                              className="block h-1.5 w-24 overflow-hidden rounded-full bg-field-2"
                            >
                              <span
                                className={row.uses >= row.limit
                                  ? "block h-full bg-warning-solid"
                                  : "block h-full bg-accent-solid"}
                                style={{ width: Math.min(100, row.uses / row.limit * 100) + "%" }}
                              />
                            </span>
                          </>
                        ) :
                        (
                          <>
                            <span>{row.uses} {row.uses === 1 ? "visit" : "visits"}</span>
                            <span className="text-fg-muted">No visit limit</span>
                          </>
                        )}
                    </span>
                    <span className="grid gap-1 text-xs">
                      <StatusValue name={row.status} />
                      <span className="text-fg-muted">
                        {row.revoked !== null
                          ? "Revoked " + display("revoked", row.revoked)
                          : "Ends " + display("expires", row.expires)}
                      </span>
                    </span>
                  </a>
                  <span className="mt-1.5 w-6 shrink-0">
                    <ShareMenu share={row} />
                  </span>
                </div>
              )
            }}
          </AccessList>
        )
      }}
    </QueryState>
  )
}
