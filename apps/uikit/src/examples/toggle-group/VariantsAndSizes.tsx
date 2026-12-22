/**
 * Toggle group example: an alignment group in every variant and size.
 * @stability unstable
 * @since 0.0.1
 */
import { AlignCenterIcon, AlignLeftIcon, AlignRightIcon } from "@envoyos/ui/icons"
import { ToggleGroup, ToggleGroupItem } from "@envoyos/ui/toggle-group"

const VARIANTS = ["ghost", "outline", "solid"] as const

const SIZES = ["sm", "md", "lg"] as const

const LEFT = ["left"]

/**
 * An alignment group in every variant and size.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function VariantsAndSizes() {
  return (
    // One row per size, so the labels line up although outline bars are shorter than wells.
    <div className="grid grid-cols-1 items-end justify-items-center gap-x-6 gap-y-5 sm:grid-cols-3">
      {SIZES.flatMap((size) =>
        VARIANTS.map((variant) => (
          <div key={`${variant}-${size}`} className="flex flex-col items-center gap-3">
            <ToggleGroup
              variant={variant}
              size={size}
              defaultValue={LEFT}
              aria-label={`Alignment, ${variant}, ${size}`}
            >
              <ToggleGroupItem value="left" aria-label="Align left">
                <AlignLeftIcon aria-hidden="true" />
              </ToggleGroupItem>
              <ToggleGroupItem value="center" aria-label="Align center">
                <AlignCenterIcon aria-hidden="true" />
              </ToggleGroupItem>
              <ToggleGroupItem value="right" aria-label="Align right">
                <AlignRightIcon aria-hidden="true" />
              </ToggleGroupItem>
            </ToggleGroup>
            <span className="font-mono text-[11px] text-fg-subtle">
              {variant}, {size}
            </span>
          </div>
        ))
      )}
    </div>
  )
}
