/**
 * Icon button example: raised icon buttons for collection controls.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { IconButton } from "@envoyos/ui/icon-button"
import { ViewIcon } from "@envoyos/ui/view-icon"

/**
 * Raised icon buttons for collection controls.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Raised() {
  const [filtering, setFiltering] = useState(false)

  return (
    <>
      <IconButton
        variant="raised"
        aria-label="Filters"
        aria-pressed={filtering}
        onClick={() => setFiltering(!filtering)}
      >
        <ViewIcon name="filter" size={14} />
      </IconButton>
      <IconButton variant="raised" aria-label="Display options" disabled>
        <ViewIcon name="display" size={14} />
      </IconButton>
    </>
  )
}
