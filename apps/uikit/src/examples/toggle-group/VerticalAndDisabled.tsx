/**
 * Toggle group example: a vertical group, a disabled group and one disabled item.
 * @stability unstable
 * @since 0.0.1
 */
import { AlignCenterIcon, AlignLeftIcon } from "@envoyos/ui/icons"
import { ToggleGroup, ToggleGroupItem } from "@envoyos/ui/toggle-group"

const LEFT = ["left"]

/**
 * A vertical group, a disabled group and one disabled item.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function VerticalAndDisabled() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <ToggleGroup variant="outline" orientation="vertical" defaultValue={LEFT} aria-label="Alignment, vertical">
        <ToggleGroupItem value="left">Left</ToggleGroupItem>
        <ToggleGroupItem value="center">Center</ToggleGroupItem>
        <ToggleGroupItem value="right">Right</ToggleGroupItem>
      </ToggleGroup>
      <ToggleGroup disabled defaultValue={LEFT} aria-label="Alignment, disabled">
        <ToggleGroupItem value="left" aria-label="Align left">
          <AlignLeftIcon aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="center" aria-label="Align center">
          <AlignCenterIcon aria-hidden="true" />
        </ToggleGroupItem>
      </ToggleGroup>
      <ToggleGroup variant="outline" defaultValue={LEFT} aria-label="Alignment, one disabled">
        <ToggleGroupItem value="left">Left</ToggleGroupItem>
        <ToggleGroupItem value="center" disabled>
          Center
        </ToggleGroupItem>
        <ToggleGroupItem value="right">Right</ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}
