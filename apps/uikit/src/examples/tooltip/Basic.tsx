/**
 * Tooltip example: tooltips name the icon buttons of a toolbar.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { buttonVariants } from "@envoyos/ui/button"
import { ExternalLinkIcon, PauseIcon, PlayIcon, PlusIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"
import { toast } from "@envoyos/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

const GHOST_ICON = buttonVariants({ variant: "ghost", size: "icon" })

/**
 * Tooltips name the icon buttons of a toolbar.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  const [paused, setPaused] = useState(false)

  const toggleSync = () => {
    setPaused(!paused)
    toast(paused ? "Sync resumed" : "Sync paused")
  }

  return (
    <div className="flex gap-2 rounded-xl bg-bg p-1.5 shadow-card">
      <Tooltip>
        <TooltipTrigger
          className={GHOST_ICON}
          aria-label="New project"
          onClick={() => toast.success("Created Untitled project")}
        >
          <PlusIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent>New project</TooltipContent>
      </Tooltip>
      {/* closeOnPress={false} keeps the tooltip open so its text can follow the state. */}
      <Tooltip closeOnPress={false}>
        <TooltipTrigger className={GHOST_ICON} aria-label={paused ? "Resume sync" : "Pause sync"} onClick={toggleSync}>
          {paused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
        </TooltipTrigger>
        <TooltipContent>
          <TextMorph>{paused ? "Resume sync" : "Pause sync"}</TextMorph>
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          className={GHOST_ICON}
          aria-label="Open in a new tab"
          onClick={() => toast("Opened Website in a new tab")}
        >
          <ExternalLinkIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent>Open in a new tab</TooltipContent>
      </Tooltip>
    </div>
  )
}
