/**
 * Owner review of individual grants. Resource content stays with the source app.
 * @stability unstable
 * @since 0.0.1
 */
import { Breakdown } from "../../../components/Breakdown.tsx"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, state } from "../../../lib/records.ts"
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
  const { rows, selected } = useScreen()
  const statuses = rows.map(state)
  const groups = ["Active", "Limit reached", "Unavailable", "Expired", "Revoked"]
  const grants = rows.map((row) => {
    const { scope, access, recipient } = shareTerms(row)

    return {
      ...row,
      scope,
      access,
      summary: recipient,
      limit: String(row.uses) + " / " + (row.limit ?? "∞")
    }
  })

  return (
    <ResourceList rows={grants} inspector={selected && <ShareReview row={selected} />}>
      <Breakdown
        label="Shares on this page"
        groups={groups.map((name) => [name, statuses.filter((status) => status === name).length])}
      />
      <p className="px-3 py-2 text-xs text-fg-muted @min-[720px]:px-[22px]">
        Only successful visits count toward the limit. Access is checked on every visit.
      </p>
    </ResourceList>
  )
}
