/**
 * Popover example: a share popover with an invite link to copy and the people who have access.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { CopyButton } from "@envoyos/ui/copy-button"
import { Share2Icon } from "@envoyos/ui/icons"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@envoyos/ui/popover"

const LINK = "https://app.example.com/p/website"

const PEOPLE = [
  { name: "Tomás Reyes", email: "tomas@example.com", role: "Owner" },
  { name: "Mira Okafor", email: "mira@example.com", role: "Editor" },
  { name: "Jonah Pierce", email: "jonah@example.com", role: "Viewer" }
]

/**
 * A share popover with an invite link to copy and the people who have access.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return (
    <Popover>
      <PopoverTrigger>
        <Share2Icon aria-hidden="true" />
        Share
      </PopoverTrigger>
      <PopoverContent showClose className="w-[320px]">
        <PopoverTitle>Invite link</PopoverTitle>
        <PopoverDescription>Anyone with it can view the Website project.</PopoverDescription>
        <div className="mt-3 flex h-11 items-center gap-2 rounded-md bg-field ps-3 pe-1.5 text-[15px] font-medium">
          <span className="min-w-0 flex-1 truncate">app.example.com/p/website</span>
          <CopyButton value={LINK} label="Copy invite link" iconOnly />
        </div>
        <p className="mt-4 mb-2 text-[12px] font-medium text-fg-subtle">People with access</p>
        <ul className="flex flex-col gap-2.5">
          {PEOPLE.map((person) => (
            <li key={person.email} className="flex items-center gap-3 text-sm">
              <Avatar size="sm" name={person.name} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{person.name}</span>
                <span className="truncate text-[12px] text-fg-muted">{person.email}</span>
              </span>
              <span className="text-[13px] text-fg-muted">{person.role}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
