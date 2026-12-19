/**
 * Owner review of individual grants. Resource content stays with the source app.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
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

import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry, humanize, keyOf, state, title } from "../../../lib/records.ts"
import { RowActions } from "../../intelligence/components/RowActions.tsx"
import { AccessList } from "../components/AccessList.tsx"
import { shareTerms } from "../model/shares.ts"

function ShareReview({ row }: { row: Entry }) {
  const screen = useScreen()
  const { scope, recipient } = shareTerms(row)
  const status = state(row)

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
      {status === "Active" && row.live === true && (
        <p className="text-fg-muted">Recipients can see later edits to this item.</p>
      )}
      <RelatedActivity {...screen} page="audit" match={(event) => event.target === row.id} />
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
  const { rows, selected, href } = useScreen()
  const grants = rows.map((row) => {
    const { scope, access, recipient } = shareTerms(row)

    return {
      ...row,
      scope,
      access,
      summary: recipient,
      visits: row.limit,
      limit: String(row.uses) + " / " + (row.limit ?? "∞")
    }
  })

  return (
    <AccessList
      label="Shared items"
      rows={grants}
      group={state}
      inspector={selected && <ShareReview row={selected} />}
      toolbar={
        <a className="focus-ring inline-flex items-center gap-1 hover:text-ink" href={href("guests")}>
          Members <ArrowUpRightIcon size={14} />
        </a>
      }
    >
      {(row) => {
        const Icon = row.resource === "drop" ? UploadIcon : row.resource === "document" ? FileTextIcon : FolderIcon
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
              aria-label={title(row)}
              data-record=""
              href={href("shares", keyOf(row))}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-field text-icon">
                  <Icon size={18} />
                </span>
                <span className="grid gap-1">
                  <span className="font-medium text-ink">{title(row)}</span>
                  <span className="text-xs text-fg-muted">
                    <AppLabel app={String(row.app)} />
                  </span>
                </span>
              </span>
              <span className="grid gap-1 text-xs">
                <span className="flex items-center gap-1.5">
                  <Audience size={14} />
                  {row.audience === "guest" ? "Invited guest" : String(row.summary)}
                </span>
                <span className="text-fg-muted">{humanize(String(row.access))}</span>
              </span>
              <span className="grid gap-1 text-xs tabular-nums">
                {typeof row.visits === "number" ?
                  (
                    <>
                      <span>{String(row.uses)} of {row.visits} visits</span>
                      <span aria-hidden="true" className="block h-1.5 w-24 overflow-hidden rounded-full bg-field-2">
                        <span
                          className={Number(row.uses) >= row.visits
                            ? "block h-full bg-warning-solid"
                            : "block h-full bg-accent-solid"}
                          style={{ width: Math.min(100, Number(row.uses) / row.visits * 100) + "%" }}
                        />
                      </span>
                    </>
                  ) :
                  (
                    <>
                      <span>{String(row.uses)} {row.uses === 1 ? "visit" : "visits"}</span>
                      <span className="text-fg-muted">No visit limit</span>
                    </>
                  )}
              </span>
              <span className="grid gap-1 text-xs">
                <Status row={row} />
                <span className="text-fg-muted">
                  {row.revoked
                    ? "Revoked " + display("revoked", row.revoked)
                    : "Ends " + display("expires", row.expires)}
                </span>
              </span>
            </a>
            <span className="mt-1.5 w-6 shrink-0">
              <RowActions row={row} />
            </span>
          </div>
        )
      }}
    </AccessList>
  )
}
