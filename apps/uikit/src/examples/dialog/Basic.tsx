/**
 * Dialog example: a share dialog with a link to copy and the people who have access.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { CopyButton } from "@envoyos/ui/copy-button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Share2Icon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"

const LINK = "https://app.example.com/p/website"

const ACCESS = [
  { name: "Tomás Reyes", email: "tomas@example.com", level: "Owner" },
  { name: "Mira Okafor", email: "mira@example.com", level: "Can edit" },
  { name: "Jonah Pierce", email: "jonah@example.com", level: "Can view" }
]

/**
 * A share dialog with a link to copy and the people who have access.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return (
    <Dialog>
      <DialogTrigger variant="secondary">
        <Share2Icon aria-hidden="true" />
        Share
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share Website</DialogTitle>
          <DialogDescription>Anyone with the link can view it.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          <div className="flex items-center gap-2">
            <Input readOnly value={LINK} aria-label="Project link" className="min-w-0 flex-1" />
            <CopyButton value={LINK} label="Copy" variant="secondary" size="md" />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium text-fg-muted">People with access</p>
            <ul>
              {ACCESS.map((person) => (
                <li key={person.email} className="flex h-14 items-center gap-3">
                  <Avatar name={person.name} size="sm" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{person.name}</span>
                    <span className="truncate text-sm text-fg-muted">{person.email}</span>
                  </div>
                  <span className="shrink-0 text-sm text-fg-muted">{person.level}</span>
                </li>
              ))}
            </ul>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose>Done</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
