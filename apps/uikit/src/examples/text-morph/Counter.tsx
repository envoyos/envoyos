/**
 * Text morph example: a counter whose digits spring into place.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { PlusIcon, UsersIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"

const SPRING = { stiffness: 260, damping: 22 } as const

/**
 * A counter whose digits spring into place.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Counter() {
  const [count, setCount] = useState(24)

  return (
    <div className="flex flex-col items-center gap-4">
      <span className="font-display text-[56px] leading-none font-semibold tracking-[-0.04em] tabular">
        <TextMorph ease={SPRING}>{count.toLocaleString("en")}</TextMorph>
      </span>
      <span className="flex items-center gap-1.5 text-fg-muted">
        <UsersIcon aria-hidden="true" className="size-4 text-icon" />
        active users
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setCount((value) => value + 1)}>
          <PlusIcon aria-hidden="true" />
          Add one
        </Button>
        <Button variant="secondary" onClick={() => setCount((value) => value + 97)}>
          <PlusIcon aria-hidden="true" />
          Add 97
        </Button>
      </div>
    </div>
  )
}
