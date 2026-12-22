/**
 * Color picker example: two scene colors, each with its hex value beside the swatch.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { ColorPicker } from "@envoyos/ui/color-picker"

/**
 * Two scene colors, each with its hex value beside the swatch.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SceneColors() {
  const [sky, setSky] = useState("#578bff")
  const [ground, setGround] = useState("#77df8a")

  return (
    <div className="flex w-full max-w-64 flex-col gap-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        Sky
        <span className="flex items-center gap-2 font-mono text-fg-muted uppercase">
          {sky}
          <ColorPicker aria-label="Sky" value={sky} onValueChange={setSky} className="pointer-coarse:size-11" />
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        Ground
        <span className="flex items-center gap-2 font-mono text-fg-muted uppercase">
          {ground}
          <ColorPicker
            aria-label="Ground"
            value={ground}
            onValueChange={setGround}
            className="pointer-coarse:size-11"
          />
        </span>
      </div>
    </div>
  )
}
