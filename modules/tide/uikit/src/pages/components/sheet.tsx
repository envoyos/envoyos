import { type FormEvent, useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { Field, FieldDescription, FieldLabel } from "@envoyos/tide-ui/field"
import { Input } from "@envoyos/tide-ui/input"
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@envoyos/tide-ui/sheet"
import { Textarea } from "@envoyos/tide-ui/textarea"
import { toast } from "@envoyos/tide-ui/toast"
import { FolderIcon, UserPlusIcon, UsersIcon } from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Sheet",
  group: "Overlays",
  order: 4,
  lead: "A panel that slides in from an edge.",
  uses: ["@ui-sdk/react/drawer"]
}

type Side = "left" | "right" | "top" | "bottom"
type Size = "sm" | "md" | "lg"

interface Project {
  readonly name: string
  readonly description: string
}

const WEBSITE: Project = {
  name: "Website",
  description: "Marketing site, docs and the changelog, with a staging copy for every pull request."
}

const SIDES: ReadonlyArray<{ readonly side: Side; readonly size: Size; readonly label: string }> = [
  { side: "left", size: "md", label: "Left" },
  { side: "right", size: "md", label: "Right" },
  { side: "top", size: "md", label: "Top" },
  { side: "bottom", size: "md", label: "Bottom" }
]

const WIDTHS: ReadonlyArray<{ readonly side: Side; readonly size: Size; readonly label: string }> = [
  { side: "right", size: "sm", label: "Small" },
  { side: "right", size: "lg", label: "Large" }
]

/** A project card whose sheets edit it for real. */
function EditableProject({ sheets }: { readonly sheets: typeof SIDES }) {
  const [project, setProject] = useState(WEBSITE)
  return (
    <div className="flex w-full max-w-[440px] flex-col items-center gap-4">
      <div className="flex w-full items-start gap-3 rounded-xl bg-bg p-4 shadow-hairline">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field text-icon-strong">
          <FolderIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-medium">{project.name}</span>
          <span className="line-clamp-2 text-sm text-fg-muted">{project.description}</span>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {sheets.map((sheet) => (
          <EditProject
            key={`${sheet.side}-${sheet.size}`}
            side={sheet.side}
            size={sheet.size}
            label={sheet.label}
            project={project}
            onSave={setProject}
          />
        ))}
      </div>
    </div>
  )
}

function EditProject({
  side,
  size,
  label,
  project,
  onSave
}: {
  readonly side: Side
  readonly size: Size
  readonly label: string
  readonly project: Project
  readonly onSave: (project: Project) => void
}) {
  const [name, setName] = useState(project.name)
  const [description, setDescription] = useState(project.description)
  const sync = useCallback((open: boolean) => {
    if (open) {
      setName(project.name)
      setDescription(project.description)
    }
  }, [project])
  const save = useCallback(() => {
    onSave({ name: name.trim(), description: description.trim() })
    toast.success("Project saved", { description: `${name.trim()} is up to date.` })
  }, [description, name, onSave])
  return (
    <Sheet side={side} onOpenChange={sync}>
      <SheetTrigger variant="outline">{label}</SheetTrigger>
      <SheetContent size={size}>
        <SheetHeader>
          <SheetTitle>Edit project</SheetTitle>
          <SheetDescription>
            Rename it and change how it appears in the sidebar. Changes save when you press Save.
          </SheetDescription>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-5 pt-1">
          <Field>
            <FieldLabel>Name</FieldLabel>
            <Input value={name} onValueChange={setName} />
          </Field>
          <Field>
            <FieldLabel>Description</FieldLabel>
            <Textarea value={description} onValueChange={setDescription} maxLength={160} />
            <FieldDescription>{160 - description.length} characters left.</FieldDescription>
          </Field>
        </SheetBody>
        <SheetFooter>
          <SheetClose>Cancel</SheetClose>
          <SheetClose variant="primary" action={save} disabled={name.trim() === ""}>
            Save
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

interface Row {
  readonly name: string
  readonly username?: string
  readonly role: string
  readonly invited?: boolean
}

const MEMBERS: ReadonlyArray<Row> = TEAM.map((member) => ({
  name: member.name,
  username: member.username,
  role: member.role
}))

function TeamSheet() {
  const [rows, setRows] = useState(MEMBERS)
  const [email, setEmail] = useState("")
  const invite = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const address = email.trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
        toast.error("Enter an email address", { description: "Like name@company.com." })
        return
      }
      setRows((list) => [{ name: address, role: "Member", invited: true }, ...list])
      setEmail("")
      toast.success("Invite sent", { description: `${address} can join Acme Inc.` })
    },
    [email]
  )
  return (
    <Sheet>
      <SheetTrigger variant="outline">
        <UsersIcon aria-hidden="true" />
        {rows.length} members
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Team members</SheetTitle>
          <SheetDescription>Everyone in Acme Inc.</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <ul className="flex flex-col">
            {rows.map((row) => (
              <li
                key={row.username ?? row.name}
                className="flex h-14 min-w-0 items-center gap-3 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <Avatar name={row.name} {...(row.username ? { src: avatar(row.username) } : {})} size="sm" />
                <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
                {row.invited ?
                  <Badge tone="info">Invited</Badge> :
                  <span className="shrink-0 text-sm text-fg-subtle">{row.role}</span>}
              </li>
            ))}
          </ul>
        </SheetBody>
        <SheetFooter>
          <form onSubmit={invite} noValidate className="flex w-full gap-2">
            <Input
              type="email"
              value={email}
              onValueChange={setEmail}
              placeholder="name@company.com"
              aria-label="Email to invite"
              className="min-w-0 flex-1"
            />
            <Button type="submit">
              <UserPlusIcon aria-hidden="true" />
              Invite
            </Button>
          </form>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

const PROPS = [
  {
    name: "Sheet side",
    type: "\"right\" | \"left\" | \"top\" | \"bottom\" | \"start\" | \"end\"",
    default: "\"right\"",
    description: "The edge it slides from."
  },
  {
    name: "SheetContent size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "Width of side sheets."
  },
  { name: "SheetContent showClose", type: "boolean", default: "true", description: "The corner close button." },
  { name: "SheetContent grip", type: "boolean", default: "false", description: "Drawer's grabber, for bottom sheets." },
  {
    name: "SheetClose block",
    type: "boolean",
    default: "false",
    description: "Stack footer buttons on bottom sheets."
  }
] as const

export default function SheetPage() {
  return (
    <>
      <Section title="Sides">
        <Preview
          height="lg"
          code={`<Sheet side="right">
  <SheetTrigger variant="outline">Right</SheetTrigger>
  <SheetContent>
    <SheetHeader>
      <SheetTitle>Edit project</SheetTitle>
      <SheetDescription>…</SheetDescription>
    </SheetHeader>
    <SheetBody>
      <Field><FieldLabel>Name</FieldLabel><Input value={name} onValueChange={setName} /></Field>
    </SheetBody>
    <SheetFooter>
      <SheetClose>Cancel</SheetClose>
      <SheetClose variant="primary" action={save}>Save</SheetClose>
    </SheetFooter>
  </SheetContent>
</Sheet>`}
        >
          <EditableProject sheets={SIDES} />
        </Preview>
      </Section>

      <Section title="Widths">
        <Preview height="lg" code={`<SheetContent size="sm" />  // 320px\n<SheetContent size="lg" />  // 540px`}>
          <EditableProject sheets={WIDTHS} />
        </Preview>
      </Section>

      <Section title="Long content">
        <Preview
          code={`<SheetBody>…every member…</SheetBody>\n<SheetFooter>\n  <form onSubmit={invite}>\n    <Input type="email" />\n    <Button type="submit"><UserPlusIcon /> Invite</Button>\n  </form>\n</SheetFooter>`}
        >
          <TeamSheet />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
