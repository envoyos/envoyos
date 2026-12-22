/**
 * Donut chart example: a small ring of storage by file type, without a legend.
 * @stability unstable
 * @since 0.0.1
 */
import { DonutChart, type DonutSegment } from "@envoyos/ui/donut-chart"

const STORAGE: ReadonlyArray<DonutSegment> = [
  { key: "documents", label: "Documents", value: 2412, color: "accent" },
  { key: "images", label: "Images", value: 1530, color: "sky" },
  { key: "video", label: "Video", value: 988, color: "leaf" },
  { key: "other", label: "Other", value: 402, color: "sun" }
]

/**
 * A small ring of storage by file type, without a legend.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithoutLegend() {
  return (
    <DonutChart
      segments={STORAGE}
      legend={false}
      size={160}
      thickness={18}
      label="Storage used by file type"
      centerLabel="MB"
    />
  )
}
