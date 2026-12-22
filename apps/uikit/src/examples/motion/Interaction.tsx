/**
 * Motion example: a settings row whose button keeps its place while a panel opens below it.
 * @stability unstable
 * @since 0.0.1
 */
import { useId, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { MorphHeight } from "@envoyos/ui/morph"
import { Switch } from "@envoyos/ui/switch"

/**
 * A settings row whose button keeps its place while a panel opens below it.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Interaction() {
  const [expanded, setExpanded] = useState(false)
  const panel = useId()

  return (
    <div className="w-full max-w-sm rounded-lg bg-panel shadow-card">
      <div className="flex items-center justify-between gap-3 p-3 text-[13px] font-medium">
        Notifications
        <Button
          variant="secondary"
          aria-expanded={expanded}
          aria-controls={panel}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Done" : "Configure"}
        </Button>
      </div>
      <MorphHeight>
        <div id={panel} hidden={!expanded} className="border-t border-hairline p-3 text-[13px]">
          <label className="flex items-center justify-between gap-2">
            Email updates
            <Switch size="sm" defaultChecked />
          </label>
        </div>
      </MorphHeight>
    </div>
  )
}
