/**
 * Spinner example: spinners inside status chips, beside a label and in a pending button.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { SaveIcon } from "@envoyos/ui/icons"
import { Spinner } from "@envoyos/ui/spinner"
import { toast } from "@envoyos/ui/toast"

/**
 * Spinners inside status chips, beside a label and in a pending button.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InContext() {
  // Returning the promise keeps the button pending, with its own spinner, until the save finishes.
  const save = () => new Promise((resolve) => setTimeout(resolve, 1500)).then(() => toast.success("Changes saved"))

  return (
    <>
      <span className="inline-flex h-8 items-center gap-2 rounded-md bg-info-tint px-3 text-[13px] font-medium text-info-fg">
        <Spinner size={14} />
        Syncing changes
      </span>
      <span className="inline-flex h-8 items-center gap-2 rounded-md bg-ink px-3 text-[13px] font-medium text-on-ink">
        <Spinner size={14} />
        Importing files, 2 of 3
      </span>
      <span className="inline-flex h-8 items-center gap-2 rounded-md bg-accent-solid px-3 text-[13px] font-medium text-white">
        <Spinner size={14} />
        Deploying
      </span>
      <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
        <Spinner size={14} label="Loading projects" />
        Loading
      </span>
      <Button onClick={save}>
        <SaveIcon aria-hidden="true" />
        Save changes
      </Button>
    </>
  )
}
