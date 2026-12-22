/**
 * Icon button example: toolbar actions with tooltips, a toggle and a disabled button.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { IconButton } from "@envoyos/ui/icon-button"
import { SearchIcon, SettingsIcon, StarIcon } from "@envoyos/ui/icons"

/**
 * Toolbar actions with tooltips, a toggle and a disabled button.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Toolbar() {
  const [searching, setSearching] = useState(false)

  const [favorite, setFavorite] = useState(false)

  return (
    <>
      <IconButton aria-label="Search" shortcut="F" aria-pressed={searching} onClick={() => setSearching(!searching)}>
        <SearchIcon size={15} aria-hidden="true" />
      </IconButton>
      <IconButton
        aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
        aria-pressed={favorite}
        onClick={() => setFavorite(!favorite)}
      >
        <StarIcon size={15} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
      </IconButton>
      <IconButton aria-label="Settings" disabled>
        <SettingsIcon size={15} aria-hidden="true" />
      </IconButton>
    </>
  )
}
