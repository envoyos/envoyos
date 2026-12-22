/**
 * Button example: icon-only buttons in every icon size, each named with aria-label.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { CopyButton } from "@envoyos/ui/copy-button"
import { MoreHorizontalIcon, PlusIcon, SettingsIcon } from "@envoyos/ui/icons"

const ICON_SIZES = ["icon-xs", "icon-sm", "icon", "icon-lg"] as const

/**
 * Icon-only buttons in every icon size, each named with aria-label.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function IconButtons() {
  return (
    <>
      {ICON_SIZES.map((size) => (
        <CopyButton key={size} iconOnly size={size} variant="secondary" value="prj_1" label="Copy project ID" />
      ))}
      <Button size="icon" variant="ghost" aria-label="Settings">
        <SettingsIcon aria-hidden="true" />
      </Button>
      <Button size="icon" variant="outline" aria-label="More">
        <MoreHorizontalIcon aria-hidden="true" />
      </Button>
      <Button size="icon" shape="rounded" aria-label="Add a task">
        <PlusIcon aria-hidden="true" />
      </Button>
    </>
  )
}
