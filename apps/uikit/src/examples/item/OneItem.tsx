/**
 * Item example: a group with a single item keeps the card surface.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Item, ItemGroup } from "@envoyos/ui/item"

/**
 * A group with a single item keeps the card surface.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function OneItem() {
  return (
    <ItemGroup className="w-full max-w-[440px]">
      <Item
        media={<Avatar name="Website" shape="square" color="#7c3aed" />}
        title="Website"
        description="The only project here"
        actions={
          <Badge tone="live" dot="pulse">
            Active
          </Badge>
        }
      />
    </ItemGroup>
  )
}
