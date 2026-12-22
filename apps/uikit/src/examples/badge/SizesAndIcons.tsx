/**
 * Badge example: the three badge sizes, and large badges with an icon.
 * @stability unstable
 * @since 0.0.1
 */
import { Badge } from "@envoyos/ui/badge"
import { CheckIcon, SparklesIcon } from "@envoyos/ui/icons"

/**
 * The three badge sizes, and large badges with an icon.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SizesAndIcons() {
  return (
    <>
      <Badge size="sm" tone="live" dot>
        Live
      </Badge>
      <Badge size="md" tone="live" dot>
        Live
      </Badge>
      <Badge size="lg" tone="live" dot="pulse">
        Live
      </Badge>
      <Badge size="lg" tone="accent">
        <SparklesIcon aria-hidden="true" />
        New
      </Badge>
      <Badge size="lg" tone="live">
        <CheckIcon aria-hidden="true" />
        Verified
      </Badge>
    </>
  )
}
