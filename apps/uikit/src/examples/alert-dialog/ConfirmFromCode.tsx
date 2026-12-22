/**
 * Alert dialog example: a remove button awaits the answer of one shared dialog that names the member.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  createConfirm
} from "@envoyos/ui/alert-dialog"
import { Avatar } from "@envoyos/ui/avatar"
import { Button } from "@envoyos/ui/button"
import { Trash2Icon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const MEMBERS = [
  { name: "Mira Okafor", username: "mira", role: "Designer" },
  { name: "Jonah Pierce", username: "jonah", role: "Product manager" },
  { name: "Leila Haddad", username: "leila", role: "Engineer" }
]

const ask = createConfirm<{ readonly name: string }>()

// The content mounts on each open, so this reads the payload that open passed to ask().
function RemoveQuestion() {
  const name = ask.controller.getPayload()?.name ?? "this member"

  return (
    <AlertDialogHeader icon={<Trash2Icon aria-hidden="true" />}>
      <AlertDialogTitle>Remove {name}?</AlertDialogTitle>
      <AlertDialogDescription>
        They lose access to every project, and their open tasks become unassigned.
      </AlertDialogDescription>
    </AlertDialogHeader>
  )
}

/**
 * A remove button awaits the answer of one shared dialog that names the member.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ConfirmFromCode() {
  const [members, setMembers] = useState(MEMBERS)

  const remove = (member: (typeof MEMBERS)[number]) => {
    ask({ name: member.name }).then((confirmed) => {
      if (!confirmed) return

      setMembers((list) => list.filter((item) => item.username !== member.username))
      toast(`${member.name} removed`, {
        action: {
          label: "Undo",
          onAction: () => setMembers((list) => MEMBERS.filter((item) => item === member || list.includes(item)))
        }
      })
    })
  }

  return (
    <div className="flex w-full max-w-[360px] flex-col gap-3">
      <ul className="overflow-hidden rounded-xl bg-bg shadow-card">
        {members.map((member) => (
          <li
            key={member.username}
            className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <Avatar name={member.name} size="sm" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{member.name}</span>
              <span className="truncate text-sm text-fg-muted">{member.role}</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="text-icon hover:text-danger"
              aria-label={`Remove ${member.name}`}
              onClick={() => remove(member)}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          </li>
        ))}
        {members.length === 0
          ? <li className="flex h-14 items-center justify-center text-[15px] text-fg-muted">No members</li>
          : null}
      </ul>
      {members.length < MEMBERS.length ?
        (
          <Button variant="ghost" className="self-center" onClick={() => setMembers(MEMBERS)}>
            Reset
          </Button>
        ) :
        null}
      <AlertDialog controller={ask.controller}>
        <AlertDialogContent>
          <RemoveQuestion />
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
