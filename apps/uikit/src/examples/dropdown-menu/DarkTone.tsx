/**
 * Dropdown menu example: a menu that stays dark in both themes.
 * @stability unstable
 * @since 0.0.1
 */
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { ArchiveIcon, CopyIcon, EllipsisIcon, ExternalLinkIcon, PlusIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const RESULTS: Readonly<Record<string, string>> = {
  new: "Created a task in Website",
  duplicate: "Duplicated Website as Website copy",
  open: "Opened Website in a new tab",
  archive: "Archived Website"
}

/**
 * A menu that stays dark in both themes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function DarkTone() {
  return (
    <DropdownMenu onAction={(value) => toast(RESULTS[value] ?? value)}>
      <DropdownMenuTrigger size="icon" variant="soft" aria-label="Project actions">
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent tone="dark" align="end">
        <DropdownMenuItem value="new" icon={<PlusIcon aria-hidden="true" />} shortcut="mod+n">
          New task
        </DropdownMenuItem>
        <DropdownMenuItem value="duplicate" icon={<CopyIcon aria-hidden="true" />} shortcut="mod+d">
          Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem value="open" icon={<ExternalLinkIcon aria-hidden="true" />}>
          Open in a new tab
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="archive" icon={<ArchiveIcon aria-hidden="true" />}>
          Archive
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
