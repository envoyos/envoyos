/**
 * Toast example: one button for each kind of toast, and one with long text and an action.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { toast } from "@envoyos/ui/toast"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const syncNow = () =>
  toast.promise(() => wait(1500), {
    loading: "Syncing 3 projects…",
    success: "Everything is up to date",
    error: "Sync failed"
  })

/**
 * One button for each kind of toast, and one with long text and an action.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Types() {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button variant="secondary" onClick={() => toast("Link copied")}>
        Default
      </Button>
      <Button
        variant="secondary"
        onClick={() => toast.success("Invite sent", { description: "To mira@example.com for the Website project" })}
      >
        Success
      </Button>
      <Button variant="secondary" onClick={() => toast.info("Sync catches up in a minute")}>
        Info
      </Button>
      <Button variant="secondary" onClick={() => toast.warning("Storage is almost full")}>
        Warning
      </Button>
      <Button
        variant="secondary"
        onClick={() => toast.error("Couldn't export the report", { description: "The server timed out. Try again." })}
      >
        Error
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast.info("Sync is catching up on Website, Mobile app and Analytics", {
            description:
              "The last sync was interrupted, so the next update may arrive a few minutes later than usual today.",
            action: { label: "Sync all projects", onAction: syncNow }
          })}
      >
        Long text
      </Button>
    </div>
  )
}
