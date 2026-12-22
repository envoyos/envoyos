/**
 * Color picker example: a disabled picker for a color the reader can't change.
 * @stability unstable
 * @since 0.0.1
 */
import { ColorPicker } from "@envoyos/ui/color-picker"

const ACCENT = "#578bff"

/**
 * A disabled picker for a color the reader can't change.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Disabled() {
  return (
    <div className="flex items-center gap-3 text-sm text-fg-muted">
      {/* The workspace owner sets the accent, so the picker shows it but opens nothing. */}
      <ColorPicker aria-label="Workspace accent" value={ACCENT} onValueChange={() => undefined} disabled />
      Set by the workspace owner
    </div>
  )
}
