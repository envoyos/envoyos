/**
 * The notice for a read that failed after an earlier one succeeded.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"

/**
 * Keep the last loaded results on screen and offer a retry, so open editors and dialogs keep their drafts.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RefreshFailed({ retry }: { retry: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline bg-warning/5 px-5 py-1.5 text-xs text-fg-muted"
    >
      Couldn’t refresh. Showing the last loaded results.
      <Button size="sm" variant="ghost" onClick={retry}>Retry</Button>
    </div>
  )
}
