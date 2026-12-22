/**
 * Easing example: a panel that eases its height with the snappy curve from a Tailwind class.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"

/**
 * A panel that eases its height with the snappy curve from a Tailwind class.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InCss() {
  const [open, setOpen] = useState(false)

  return (
    <div className="flex w-full max-w-sm flex-col items-start gap-3">
      <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Collapse" : "Expand"}
      </Button>
      {/* In plain CSS: transition: height 200ms var(--ease-snappy). */}
      <div
        className={`w-full rounded-lg bg-bg-2 shadow-hairline transition-[height] duration-200 ease-snappy motion-reduce:transition-none ${
          open ? "h-32" : "h-12"
        }`}
      />
    </div>
  )
}
