/**
 * Toast example: one toast follows a task from loading to success, or to an error with a retry.
 * @stability unstable
 * @since 0.0.1
 */
import { useRef } from "react"

import { Button } from "@envoyos/ui/button"
import { FileTextIcon, SaveIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * One toast follows a task from loading to success, or to an error with a retry.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function PromiseToasts() {
  // A ref, not state: the count only decides whether the next save fails, and nothing renders it.
  const attempts = useRef(0)

  const buildReport = () =>
    toast.promise(() => wait(2000), {
      loading: "Building the report…",
      success: { title: "Report ready", description: "12 pages, ready to download." },
      error: "Report failed"
    })

  // Every other attempt fails, starting with the first, so the retry path shows.
  const flakySave = () => {
    attempts.current += 1
    const fails = attempts.current % 2 === 1

    return wait(1500).then(() => {
      if (fails) throw new Error("Network error")
    })
  }

  const saveSettings = () =>
    toast.promise(flakySave, {
      loading: "Saving settings…",
      success: "Settings saved",
      error: {
        title: "Couldn't save settings",
        description: "Check your connection and try again.",
        action: { label: "Retry", onAction: saveSettings }
      }
    })

  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button onClick={buildReport}>
        <FileTextIcon aria-hidden="true" />
        Build report
      </Button>
      <Button variant="outline" onClick={saveSettings}>
        <SaveIcon aria-hidden="true" />
        Save settings, fails first
      </Button>
    </div>
  )
}
