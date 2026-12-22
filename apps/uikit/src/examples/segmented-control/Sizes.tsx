/**
 * Segmented control example: small icon-only, medium and large controls.
 * @stability unstable
 * @since 0.0.1
 */
import { GlobeIcon, LayoutGridIcon, ListIcon } from "@envoyos/ui/icons"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"

/**
 * Small icon-only, medium and large controls.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <SegmentedControl size="sm" defaultValue="list" aria-label="Layout">
        <SegmentedControlItem value="list" aria-label="List">
          <ListIcon aria-hidden="true" />
        </SegmentedControlItem>
        <SegmentedControlItem value="grid" aria-label="Grid">
          <LayoutGridIcon aria-hidden="true" />
        </SegmentedControlItem>
      </SegmentedControl>
      <SegmentedControl defaultValue="all" aria-label="Workspace">
        <SegmentedControlItem value="all">
          <GlobeIcon aria-hidden="true" />
          All
        </SegmentedControlItem>
        <SegmentedControlItem value="personal">Personal</SegmentedControlItem>
        <SegmentedControlItem value="team">Team</SegmentedControlItem>
      </SegmentedControl>
      <SegmentedControl size="lg" defaultValue="month" aria-label="Period">
        <SegmentedControlItem value="week">Week</SegmentedControlItem>
        <SegmentedControlItem value="month">Month</SegmentedControlItem>
        <SegmentedControlItem value="all">All time</SegmentedControlItem>
      </SegmentedControl>
    </div>
  )
}
