/**
 * Toggle group example: reactions whose icons fill in their tone when picked.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { HeartIcon, StarIcon, ThumbsUpIcon } from "@envoyos/ui/icons"
import { ToggleGroup, ToggleGroupItem } from "@envoyos/ui/toggle-group"

const REACTIONS = [
  { value: "love", label: "Love", icon: <HeartIcon aria-hidden="true" />, tone: "danger", count: 12 },
  { value: "star", label: "Star", icon: <StarIcon aria-hidden="true" />, tone: "warning", count: 4 },
  { value: "agree", label: "Agree", icon: <ThumbsUpIcon aria-hidden="true" />, tone: "accent", count: 7 }
] as const

/**
 * Reactions whose icons fill in their tone when picked.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Reactions() {
  const [picked, setPicked] = useState<Array<string>>(["love"])

  return (
    <ToggleGroup multiple variant="fill" value={picked} onValueChange={setPicked} aria-label="Reactions">
      {REACTIONS.map((reaction) => (
        <ToggleGroupItem key={reaction.value} value={reaction.value} tone={reaction.tone}>
          {reaction.icon}
          <span className="sr-only">{reaction.label}</span>
          <span className="tabular">{picked.includes(reaction.value) ? reaction.count + 1 : reaction.count}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
