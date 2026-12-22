/**
 * Text morph example: a button label that morphs to the next step on each press.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { TextMorph } from "@envoyos/ui/text-morph"

const LABELS = ["Continue", "Confirm", "Confirm the order", "Done"] as const

/**
 * A button label that morphs to the next step on each press.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Labels() {
  const [index, setIndex] = useState(0)

  return (
    <Button className="min-w-[200px]" onClick={() => setIndex((index + 1) % LABELS.length)}>
      {/* Labels that change length read better with a slower morph than the 200 ms default. */}
      <TextMorph duration={420}>{LABELS[index] ?? LABELS[0]}</TextMorph>
    </Button>
  )
}
