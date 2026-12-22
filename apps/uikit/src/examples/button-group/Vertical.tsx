/**
 * Button group example: zoom controls stacked vertically.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { ButtonGroup } from "@envoyos/ui/button-group"
import { RotateCcwIcon, ZoomInIcon, ZoomOutIcon } from "@envoyos/ui/icons"

const ZOOM_LEVELS = [50, 75, 100, 125, 150, 200] as const

const DEFAULT_LEVEL = 2

/**
 * Zoom controls stacked vertically.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Vertical() {
  const [level, setLevel] = useState(DEFAULT_LEVEL)

  const last = ZOOM_LEVELS.length - 1

  return (
    <div className="flex items-center gap-3">
      <ButtonGroup orientation="vertical" aria-label="Zoom">
        <Button
          variant="outline"
          size="icon"
          aria-label="Zoom in"
          onClick={() => setLevel((index) => Math.min(last, index + 1))}
          disabled={level === last}
        >
          <ZoomInIcon aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Reset zoom"
          onClick={() => setLevel(DEFAULT_LEVEL)}
          disabled={level === DEFAULT_LEVEL}
        >
          <RotateCcwIcon aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Zoom out"
          onClick={() => setLevel((index) => Math.max(0, index - 1))}
          disabled={level === 0}
        >
          <ZoomOutIcon aria-hidden="true" />
        </Button>
      </ButtonGroup>
      <span className="w-12 text-sm font-medium tabular" aria-live="polite">{ZOOM_LEVELS[level]}%</span>
    </div>
  )
}
