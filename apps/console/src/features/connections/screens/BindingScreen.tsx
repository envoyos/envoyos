/**
 * Binding details for the selected record.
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
export function BindingScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return (
    <>
      {typeof row.connection === "string" && (
        <a className="inline-block mb-4 text-fg-muted hover:text-ink" href={screen.href("accounts", row.connection)}>
          View connected account
        </a>
      )}
      <RelatedActivity {...screen} page="executions" match={(request) => request.binding === row.id} />
    </>
  )
}
