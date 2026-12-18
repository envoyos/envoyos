import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Breakdown } from "../../../components/Breakdown.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf, state } from "../../../lib/records.ts"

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
        <div className="px-3 pt-4 text-sm text-fg-muted @min-[720px]:px-[22px]">
          Invite guests from{" "}
          <a className="text-fg underline" href={href("applications")}>Applications</a>. Confirm their ID here once they
          open the invite. Use their ID to share individual items.
          {review.length > 0 && (
            <div role="status" className="mt-3 rounded-lg border border-hairline p-3 text-xs">
              <p className="font-medium text-warning-fg">Review guests with ongoing access for 90 days or more</p>
              <ul className="mt-2 grid gap-2">
                {review.map((row) => (
                  <li key={keyOf(row)} className="flex flex-wrap items-center gap-2">
                    <a className="text-fg underline" href={href("guests", keyOf(row))}>{String(row.name)}</a>
                    <AppLabel app={String(row.app)} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      }
    >
      <Breakdown
        label="Invitations on this page"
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
