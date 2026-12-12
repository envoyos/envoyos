/**
 * Device details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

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
          View machine capacity and attempts
        </a>
      )}
      {Array.isArray(row.actions) && row.actions.length > 0 && (
        <section>
          <h3 className="mb-2 font-medium">Allowed actions</h3>
          <div className="flex flex-wrap gap-2">
            {row.actions.map((action) => (
              <span className="rounded-md bg-field px-2 py-1 font-mono text-xs" key={String(action)}>
                {String(action)}
              </span>
            ))}
          </div>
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
