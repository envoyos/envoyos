/**
 * Item example: a team list whose rows open a profile and keep their own actions.
 * @stability unstable
 * @since 0.0.1
 */
import { type MouseEvent, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { CopyIcon, EllipsisIcon, RotateCcwIcon, ShieldCheckIcon, ShieldIcon, UserMinusIcon } from "@envoyos/ui/icons"
import { Item, ItemGroup, ItemLink } from "@envoyos/ui/item"
import { toast } from "@envoyos/ui/toast"

interface Member {
  readonly name: string
  readonly username: string
  readonly role: string
  readonly email: string
}

const TEAM: ReadonlyArray<Member> = [
  { name: "Ana Silva", username: "ana", role: "Owner", email: "ana@example.com" },
  { name: "Tomás Reyes", username: "tomas", role: "Engineer", email: "tomas@example.com" },
  { name: "Mira Okafor", username: "mira", role: "Designer", email: "mira@example.com" }
]

const copyEmail = (email: string) => {
  navigator.clipboard.writeText(email).then(
    () => toast.success("Email copied", { description: email }),
    () => toast.error("Couldn’t copy the email", { description: email })
  )
}

function MemberItem({ member, admin, onAdmin, onRemove }: {
  readonly member: Member
  readonly admin: boolean
  readonly onAdmin: (member: Member) => void
  readonly onRemove: (member: Member) => void
}) {
  // The demo stays on the page; an app lets the link navigate.
  const open = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    toast(`Opened ${member.name}`)
  }

  return (
    <Item
      interactive
      media={<Avatar name={member.name} />}
      title={
        <ItemLink href={`/team/${member.username}`} onClick={open}>
          {member.name}
        </ItemLink>
      }
      description={`${member.role}, ${member.email}`}
      actions={
        <>
          {admin ?
            (
              <Badge tone="accent">
                <ShieldCheckIcon aria-hidden="true" />
                Admin
              </Badge>
            ) :
            null}
          <DropdownMenu>
            <DropdownMenuTrigger variant="ghost" size="icon" aria-label={`Actions for ${member.name}`}>
              <EllipsisIcon aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem icon={<CopyIcon aria-hidden="true" />} onSelect={() => copyEmail(member.email)}>
                Copy email
              </DropdownMenuItem>
              <DropdownMenuItem icon={<ShieldIcon aria-hidden="true" />} onSelect={() => onAdmin(member)}>
                {admin ? "Remove admin" : "Make admin"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                icon={<UserMinusIcon aria-hidden="true" />}
                destructive
                onSelect={() => onRemove(member)}
              >
                Remove from team
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      }
    />
  )
}

/**
 * A team list whose rows open a profile and keep their own actions.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Group() {
  const [people, setPeople] = useState(TEAM)
  const [admins, setAdmins] = useState<ReadonlySet<string>>(() => new Set(["ana"]))
  const [restored, setRestored] = useState(false)

  const toggleAdmin = (member: Member) => {
    setAdmins((current) => {
      const next = new Set(current)
      if (!next.delete(member.username)) next.add(member.username)

      return next
    })
  }

  const remove = (member: Member) => {
    setPeople((current) => current.filter((person) => person.username !== member.username))
    toast(`Removed ${member.name}`, {
      action: {
        label: "Undo",
        onAction: () => setPeople((current) => TEAM.filter((person) => person === member || current.includes(person)))
      }
    })
  }

  const restore = () => {
    setRestored(true)
    toast.success("Legacy API restored")
  }

  return (
    <ItemGroup className="w-full max-w-[440px]">
      {people.map((person) => (
        <MemberItem
          key={person.username}
          member={person}
          admin={admins.has(person.username)}
          onAdmin={toggleAdmin}
          onRemove={remove}
        />
      ))}
      <Item
        media={<Avatar name="Legacy API" shape="square" color="#0b7a52" />}
        title="Legacy API"
        description={restored ? "Restored just now" : "Archived on March 2"}
        actions={restored ?
          (
            <Badge tone="live" dot="pulse">
              Active
            </Badge>
          ) :
          (
            <Button variant="secondary" onClick={restore}>
              <RotateCcwIcon aria-hidden="true" />
              Restore
            </Button>
          )}
      />
    </ItemGroup>
  )
}
