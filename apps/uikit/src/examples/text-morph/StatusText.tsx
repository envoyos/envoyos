/**
 * Text morph example: a sentence that morphs only the word that changes.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { TextMorph } from "@envoyos/ui/text-morph"

const STATUSES = ["pending", "confirmed", "shipped", "delivered", "returned"] as const

/**
 * A sentence that morphs only the word that changes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function StatusText() {
  const [index, setIndex] = useState(0)

  return (
    <button
      type="button"
      onClick={() => setIndex((index + 1) % STATUSES.length)}
      className="inline-flex h-8 items-center rounded-md bg-bg px-3 text-[13px] font-medium shadow-control press focus-ring dark:bg-bg-2"
    >
      <TextMorph>{`The order is ${STATUSES[index] ?? STATUSES[0]}`}</TextMorph>
    </button>
  )
}
