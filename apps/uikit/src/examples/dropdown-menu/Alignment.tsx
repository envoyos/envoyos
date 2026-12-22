/**
 * Dropdown menu example: every row type in one menu, with and without icons, so their labels line up.
 * @stability unstable
 * @since 0.0.1
 */
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { CopyIcon, LockIcon, Share2Icon, Trash2Icon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * Every row type in one menu, with and without icons, so their labels line up.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Alignment() {
  return (
    <DropdownMenu onAction={(value) => toast(`Chose “${value}”`)}>
      <DropdownMenuTrigger variant="secondary">Every row type</DropdownMenuTrigger>
      <DropdownMenuContent className="w-[260px]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Website</DropdownMenuLabel>
          <DropdownMenuItem value="With an icon" icon={<CopyIcon aria-hidden="true" />} shortcut="mod+c">
            With an icon
          </DropdownMenuItem>
          <DropdownMenuItem value="Without an icon">Without an icon</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger icon={<Share2Icon aria-hidden="true" />}>Submenu</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem value="Copy link" icon={<CopyIcon aria-hidden="true" />}>
                Copy link
              </DropdownMenuItem>
              <DropdownMenuItem value="Plain row">Plain row</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem value="notifications" defaultChecked>
          Checkbox, no icon
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem value="lock" icon={<LockIcon aria-hidden="true" />}>
          Checkbox with an icon
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup defaultValue="day">
          <DropdownMenuLabel>Email summary</DropdownMenuLabel>
          <DropdownMenuRadioItem value="day">Every morning</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="week">Once a week</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="Destructive" icon={<Trash2Icon aria-hidden="true" />} destructive>
          Destructive
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
