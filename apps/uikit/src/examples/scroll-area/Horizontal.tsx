/**
 * Scroll area example: a row of team filters that scrolls sideways.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { ScrollArea } from "@envoyos/ui/scroll-area"
import { Toggle } from "@envoyos/ui/toggle"

const TEAMS = [
  "Design",
  "Engineering",
  "Marketing",
  "Product",
  "Support",
  "Finance",
  "Open source",
  "Research",
  "Legal",
  "People"
]

/**
 * A row of team filters that scrolls sideways.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Horizontal() {
  const [chosen, setChosen] = useState<ReadonlyArray<string>>(["Design", "Engineering"])

  const toggle = (team: string, pressed: boolean) => {
    setChosen(pressed ? [...chosen, team] : chosen.filter((item) => item !== team))
  }

  return (
    <div className="flex w-full max-w-[420px] flex-col gap-3">
      <span className="text-sm text-fg-muted tabular">
        {chosen.length === 0 ? "Every team" : `${chosen.length} of ${TEAMS.length} teams`}
      </span>
      <ScrollArea orientation="horizontal">
        <div className="flex w-max gap-2 pb-3">
          {TEAMS.map((team) => (
            <Toggle
              key={team}
              variant="outline"
              pressed={chosen.includes(team)}
              onPressedChange={(pressed) => toggle(team, pressed)}
              className="rounded-md"
            >
              {team}
            </Toggle>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}
