/**
 * Item example: the three item sizes, with long text that truncates.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { CopyButton } from "@envoyos/ui/copy-button"
import { Item } from "@envoyos/ui/item"

/**
 * The three item sizes, with long text that truncates.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <Item variant="outline" size="sm" media={<Avatar name="Ana Silva" size="sm" />} title="Ana Silva" />
      <Item
        variant="outline"
        size="md"
        media={<Avatar name="Ana Silva" size="md" />}
        title="Ana Silva"
        description="ana@example.com, last active two hours ago in the Design system project"
      />
      <Item
        variant="outline"
        size="lg"
        media={<Avatar name="Ana Silva" size="lg" />}
        title="Ana Silva, owner, reviewing the design system tokens and release notes"
        description="ana@example.com, last active two hours ago in the Design system project"
        actions={<CopyButton value="ana@example.com" label="Copy email" iconOnly />}
      />
    </div>
  )
}
