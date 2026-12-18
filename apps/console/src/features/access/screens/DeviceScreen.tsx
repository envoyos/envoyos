/**
 * Device details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeviceScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return (
    <div className="grid gap-3">
      {row.kind === "worker" && (
        <a
          className="rounded-lg border border-hairline p-4 hover:bg-hover"
          href={screen.href("machines", String(row.id))}
        >
          View machine capacity and recent jobs
        </a>
      )}
      {Array.isArray(row.actions) && row.actions.length > 0 && (
        <section>
          <h3 className="mb-2 font-medium">Allowed actions</h3>
          <ul className="divide-y divide-hairline rounded-lg border border-hairline">
            {row.actions.map((action) => (
              <li
                key={String(action)}
                className="flex flex-wrap justify-between gap-x-3 gap-y-1 px-3 py-2 wrap-anywhere"
              >
                {humanize(String(action))}
                <code className="text-xs text-fg-muted">{String(action)}</code>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RelatedActivity
        {...screen}
        page="events"
        label="Recent application events"
        match={(event) => event.app === row.app}
      />
    </div>
  )
}
