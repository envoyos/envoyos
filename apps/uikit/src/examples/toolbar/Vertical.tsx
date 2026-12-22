/**
 * Toolbar example: a vertical rail of project actions.
 * @stability unstable
 * @since 0.0.1
 */
import { type MouseEvent, useState } from "react"

import { DownloadIcon, PauseIcon, PlayIcon, ShareIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"
import { Toolbar, ToolbarButton, ToolbarLink, ToolbarSeparator, ToolbarToggle } from "@envoyos/ui/toolbar"

const LINK = "https://app.example.com/p/website"

/**
 * A vertical rail of project actions.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Vertical() {
  const [paused, setPaused] = useState(false)

  // A CopyButton would leave the toolbar's arrow-key navigation, so this item copies and reports through a toast.
  const share = () => {
    navigator.clipboard.writeText(LINK).then(
      () => toast.success("Link copied", { description: "app.example.com/p/website" }),
      () => toast.error("Couldn’t copy", { description: "Allow clipboard access and try again." })
    )
  }

  const togglePause = (pressed: boolean) => {
    setPaused(pressed)
    toast(pressed ? "Deployments paused" : "Deployments resumed")
  }

  // The demo exports in place; in an app, the link downloads the file.
  const exportCsv = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    toast.success("Exported the Website project as CSV")
  }

  return (
    <Toolbar orientation="vertical" aria-label="Project actions">
      <ToolbarButton aria-label="Copy share link" onClick={share}>
        <ShareIcon aria-hidden="true" />
      </ToolbarButton>
      <ToolbarToggle
        aria-label={paused ? "Resume deployments" : "Pause deployments"}
        pressed={paused}
        onPressedChange={togglePause}
      >
        {paused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
      </ToolbarToggle>
      <ToolbarSeparator />
      <ToolbarLink href="#vertical" aria-label="Export CSV" onClick={exportCsv}>
        <DownloadIcon aria-hidden="true" />
      </ToolbarLink>
    </Toolbar>
  )
}
