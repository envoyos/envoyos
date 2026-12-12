import { useCallback, useMemo, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/tide-ui/dropdown-menu"
import { Item, ItemGroup, ItemLink } from "@envoyos/tide-ui/item"
import { toast } from "@envoyos/tide-ui/toast"
import { CopyIcon, EllipsisIcon, RotateCcwIcon, ShieldCheckIcon, ShieldIcon, UserMinusIcon } from "lucide-react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { avatar, type Member, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Item",
  group: "Display",
  order: 9,
  lead: "A row with media, a title, a line under it and actions."
}

const WEBSITE = <Avatar name="Website" shape="square" color="#7c3aed" />
const LEGACY = <Avatar name="Legacy API" shape="square" color="#0b7a52" />
const ACTIVE = (
  <Badge tone="live" dot="pulse">
    Active
  </Badge>
)
const ADMIN = (
  <Badge tone="accent">
    <ShieldCheckIcon aria-hidden="true" />
    Admin
  </Badge>
)

const copyEmail = (email: string) => {
  void navigator.clipboard.writeText(email)
  toast.success("Email copied", { description: email })
}

const copyGuillermo = () => copyEmail(GUILLERMO_EMAIL)

const COPY = (
  <Button variant="ghost" size="icon" aria-label="Copy email" onClick={copyGuillermo}>
    <CopyIcon aria-hidden="true" />
  </Button>
)

const COPY_ICON = <CopyIcon aria-hidden="true" />
const ADMIN_ICON = <ShieldIcon aria-hidden="true" />
const REMOVE_ICON = <UserMinusIcon aria-hidden="true" />

function MemberItem({
  member,
  admin,
  onAdmin,
  onRemove
}: {
  readonly member: Member
  readonly admin: boolean
  readonly onAdmin: (username: string) => void
  readonly onRemove: (member: Member) => void
}) {
  const copy = useCallback(() => copyEmail(member.email), [member.email])
  const toggleAdmin = useCallback(() => onAdmin(member.username), [member.username, onAdmin])
  const remove = useCallback(() => onRemove(member), [member, onRemove])
  const actions = useMemo(() => (
    <>
      {admin ? ADMIN : null}
      <DropdownMenu>
        <DropdownMenuTrigger variant="ghost" size="icon" aria-label={`Actions for ${member.name}`}>
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem icon={COPY_ICON} onSelect={copy}>
            Copy email
          </DropdownMenuItem>
          <DropdownMenuItem icon={ADMIN_ICON} onSelect={toggleAdmin}>
            {admin ? "Remove admin" : "Make admin"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={REMOVE_ICON} destructive onSelect={remove}>
            Remove from team
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  ), [admin, copy, member.name, remove, toggleAdmin])
  return (
    <Item
      interactive
      media={MEDIA.get(member.username)}
      title={PERSON_TITLES.get(member.username)}
      description={`${member.role}, ${member.email}`}
      actions={actions}
    />
  )
}

function Team() {
  const [people, setPeople] = useState<ReadonlyArray<Member>>(PEOPLE)
  const [admins, setAdmins] = useState<ReadonlySet<string>>(() => new Set(["shadcn"]))
  const [restored, setRestored] = useState(false)
  const toggleAdmin = useCallback(
    (username: string) =>
      setAdmins((current) => {
        const next = new Set(current)
        if (!next.delete(username)) {
          next.add(username)
        }
        return next
      }),
    []
  )
  const remove = useCallback((member: Member) => {
    setPeople((current) => current.filter((person) => person.username !== member.username))
    toast(`Removed ${member.name}`, {
      action: {
        label: "Undo",
        onAction: () => setPeople((current) => PEOPLE.filter((person) => person === member || current.includes(person)))
      }
    })
  }, [])
  const restore = useCallback(() => {
    setRestored(true)
    toast.success("Legacy API restored")
  }, [])
  const restoreButton = useMemo(
    () => (
      <Button variant="secondary" onClick={restore}>
        <RotateCcwIcon aria-hidden="true" />
        Restore
      </Button>
    ),
    [restore]
  )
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
        media={LEGACY}
        title="Legacy API"
        description={restored ? "Restored just now" : "Archived on March 2"}
        actions={restored ? ACTIVE : restoreButton}
      />
    </ItemGroup>
  )
}

const VARIANTS = ["plain", "outline", "card", "muted"] as const
const SIZES = ["sm", "md", "lg"] as const

const PEOPLE = TEAM.slice(0, 3)
const GUILLERMO = TEAM[1] as Member
const GUILLERMO_EMAIL = GUILLERMO.email

const SIZE_MEDIA = new Map(
  SIZES.map((
    size
  ) => [size, <Avatar key={size} name={GUILLERMO.name} src={avatar(GUILLERMO.username)} size={size} />])
)
const VARIANT_TITLE = <ItemLink href="#variants">Website</ItemLink>
const PERSON_TITLES = new Map(
  PEOPLE.map((person) => [
    person.username,
    <ItemLink key={person.username} href="#group">
      {person.name}
    </ItemLink>
  ])
)

const MEDIA = new Map(
  PEOPLE.map((
    person
  ) => [person.username, <Avatar key={person.username} name={person.name} src={avatar(person.username)} />])
)

const PROPS = [
  { name: "media", type: "ReactNode", description: "Avatar, icon or image on the left." },
  { name: "title", type: "ReactNode", description: "One line, truncated." },
  { name: "description", type: "ReactNode", description: "Muted line under the title." },
  { name: "actions", type: "ReactNode", description: "Badges, values or buttons on the right." },
  {
    name: "variant",
    type: "\"plain\" | \"outline\" | \"card\" | \"muted\"",
    default: "\"plain\"",
    description: "Surface."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "48, 56 or 72px minimum height."
  },
  {
    name: "interactive",
    type: "boolean",
    default: "false",
    description: "Hover and pressed states. Pair with ItemLink."
  },
  {
    name: "ItemLink",
    type: "a",
    description: "The title as a link covering the row."
  }
] as const

export default function ItemPage() {
  return (
    <>
      <Section title="Variants">
        <Preview
          height="xl"
          code={`<Item variant="card" media={<Avatar name="Website" shape="square" />} title="Website" actions={<Badge>Active</Badge>} />`}
        >
          <div className="flex w-full max-w-[440px] flex-col gap-4">
            {VARIANTS.map((variant) => (
              <Specimen key={variant} label={variant} className="w-full *:first:w-full">
                <Item
                  variant={variant}
                  interactive
                  media={WEBSITE}
                  title={VARIANT_TITLE}
                  description="Marketing site and docs"
                  actions={ACTIVE}
                />
              </Specimen>
            ))}
          </div>
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview code={`<Item size="sm" media={…} title="…" />`}>
          <div className="flex w-full max-w-[440px] flex-col gap-3">
            {SIZES.map((size) => (
              <Item
                key={size}
                variant="outline"
                size={size}
                media={SIZE_MEDIA.get(size)}
                title={size === "lg"
                  ? "Guillermo Rauch, founder, reviewing the design system tokens and release notes"
                  : "Guillermo Rauch"}
                description={size === "sm"
                  ? undefined
                  : "guillermo@example.com, last active two hours ago in the Design system project"}
                actions={size === "lg" ? COPY : undefined}
              />
            ))}
          </div>
        </Preview>
      </Section>

      <Section title="Group">
        <Preview
          stage="white"
          code={`<ItemGroup>\n  <Item interactive title={<ItemLink href="/team/shadcn">shadcn</ItemLink>} actions={<DropdownMenu>…</DropdownMenu>} />\n</ItemGroup>`}
        >
          <Team />
        </Preview>
      </Section>

      <Section title="One item">
        <Preview stage="white" code={`<ItemGroup><Item … /></ItemGroup>`}>
          <ItemGroup className="w-full max-w-[440px]">
            <Item media={WEBSITE} title="Website" description="The only project here" actions={ACTIVE} />
          </ItemGroup>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
