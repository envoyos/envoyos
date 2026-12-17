import { Breakdown } from "../../../components/Breakdown.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { state } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GuestsScreen() {
  const { rows, href } = useScreen()
  const review = rows.filter((row) =>
    state(row) === "Active" && row.expires === 253402300799999 && typeof row.createdAt === "number" &&
    row.createdAt <= Date.now() - 90 * 86400000
  )
  const statuses = rows.map(state)
  const revoked = statuses.filter((status) => status === "Revoked").length
  const expired = statuses.filter((status) => status === "Expired").length
  const confirmed = statuses.filter((status) => status === "Active").length

  return (
    <ResourceList
      rows={rows.map((row) => state(row) === "Active" ? { ...row, guestId: row.guest } : row)}
      header={
        <div className="px-5 pt-4 text-sm text-fg-muted">
          <a className="text-fg underline" href={href("applications")}>Open an application</a>{" "}
          to invite a guest. Confirm their ID here after they claim the link. Copy an active guest’s ID to share an
          individual item with them.
          {review.length > 0 && (
            <p role="status" className="mt-2 text-warning-fg">
              Check whether {review.map((row) => String(row.name) + " in " + String(row.app)).join(", ")}{" "}
              still need access. These ongoing grants are over 90 days old.
            </p>
          )}
        </div>
      }
    >
      <Breakdown
        label="Listed invitations"
        groups={[
          ["Confirmed", confirmed],
          ["Pending", rows.length - confirmed - expired - revoked],
          ["Expired", expired],
          ["Revoked", revoked]
        ]}
      />
    </ResourceList>
  )
}
