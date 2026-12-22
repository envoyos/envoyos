/**
 * Segmented control example: one disabled item, and a whole disabled control.
 * @stability unstable
 * @since 0.0.1
 */
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"

/**
 * One disabled item, and a whole disabled control.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Disabled() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <SegmentedControl defaultValue="all" aria-label="Status, one disabled">
        <SegmentedControlItem value="all">All</SegmentedControlItem>
        <SegmentedControlItem value="active">Active</SegmentedControlItem>
        <SegmentedControlItem value="archived" disabled>
          Archived
        </SegmentedControlItem>
      </SegmentedControl>
      <SegmentedControl disabled defaultValue="all" aria-label="Status, disabled">
        <SegmentedControlItem value="all">All</SegmentedControlItem>
        <SegmentedControlItem value="active">Active</SegmentedControlItem>
      </SegmentedControl>
    </div>
  )
}
