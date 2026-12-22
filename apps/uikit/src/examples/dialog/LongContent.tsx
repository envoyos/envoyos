/**
 * Dialog example: a long list of reviewers scrolls inside the body while the header and footer stay put.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar, AvatarGroup } from "@envoyos/ui/avatar"
import { Checkbox } from "@envoyos/ui/checkbox"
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
import { UsersIcon } from "@envoyos/ui/icons"
import { Label } from "@envoyos/ui/label"
import { toast } from "@envoyos/ui/toast"

const TEAM = [
  { name: "Ana Silva", username: "ana", role: "Owner" },
  { name: "Tomás Reyes", username: "tomas", role: "Engineer" },
  { name: "Mira Okafor", username: "mira", role: "Designer" },
  { name: "Jonah Pierce", username: "jonah", role: "Product manager" },
  { name: "Leila Haddad", username: "leila", role: "Engineer" },
  { name: "Kenji Watanabe", username: "kenji", role: "Data analyst" },
  { name: "Priya Nair", username: "priya", role: "Design engineer" },
  { name: "Owen Brandt", username: "owen", role: "Support lead" },
  { name: "Sofia Lindqvist", username: "sofia", role: "Engineer" },
  { name: "Malik Johnson", username: "malik", role: "Marketing lead" },
  { name: "Elena Petrova", username: "elena", role: "Finance" },
  { name: "Rafael Costa", username: "rafael", role: "Engineer" },
  { name: "Hana Kim", username: "hana", role: "Researcher" }
]

/**
 * A long list of reviewers scrolls inside the body while the header and footer stay put.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LongContent() {
  const [reviewers, setReviewers] = useState<ReadonlyArray<string>>(["tomas", "mira"])
  const [draft, setDraft] = useState(reviewers)

  // Opening starts from the saved reviewers, so a canceled edit never leaks into the next one.
  const sync = (open: boolean) => {
    if (open) setDraft(reviewers)
  }

  const toggle = (username: string, checked: boolean) => {
    setDraft(checked ? [...draft, username] : draft.filter((item) => item !== username))
  }

  const save = () => {
    setReviewers(draft)
    toast.success(draft.length === 1 ? "1 reviewer" : `${draft.length} reviewers`, {
      description: "They're notified when a change needs review."
    })
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <AvatarGroup max={5} size="sm">
        {TEAM.filter((member) => reviewers.includes(member.username)).map((member) => (
          <Avatar key={member.username} name={member.name} size="sm" />
        ))}
      </AvatarGroup>
      <Dialog onOpenChange={sync}>
        <DialogTrigger variant="secondary">
          <UsersIcon aria-hidden="true" />
          Choose reviewers
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reviewers</DialogTitle>
            <DialogDescription>Pick who reviews changes to Website.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <ul className="overflow-hidden rounded-lg shadow-hairline">
              {TEAM.map((member) => (
                <li key={member.username} className="[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]">
                  <Label className="flex h-14 w-full cursor-pointer items-center gap-3 px-4">
                    <Checkbox
                      checked={draft.includes(member.username)}
                      onCheckedChange={(checked) => toggle(member.username, checked === true)}
                    />
                    <Avatar name={member.name} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{member.name}</span>
                    <span className="shrink-0 text-sm font-normal text-fg-muted">{member.role}</span>
                  </Label>
                </li>
              ))}
            </ul>
          </DialogBody>
          <DialogFooter>
            <DialogClose>Cancel</DialogClose>
            <DialogClose variant="primary" action={save}>
              Save
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
