/**
 * Schedule details for the selected record.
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
export function ScheduleScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return (
    <>
      {typeof row.job === "string" && (
        <a className="inline-block mb-4 text-fg-muted hover:text-ink" href={screen.href("workflows", row.job)}>
          View workflow
        </a>
      )}
      <RelatedActivity
        {...screen}
        page="runs"
        label="Recent workflow runs"
        match={(run) => run.job === row.job && run.app === row.app}
      />
    </>
  )
}
