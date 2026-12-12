import { Effect } from "effect"
import { type FormEvent, useCallback, useState } from "react"

import { Avatar, AvatarGroup } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { CopyIcon, CreditCardIcon, LinkIcon, MailIcon, Share2Icon, UserPlusIcon, UsersIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
import { NativeSelect, NativeSelectOption } from "@envoyos/ui/native-select"
import { toast } from "@envoyos/ui/toast"

import { copyText } from "../../docs/clipboard.ts"
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import { WorkspaceSetupDialog } from "../../docs/workspace-setup-dialog.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Dialog",
  group: "Overlays",
  order: 1,
  lead: "A modal tray for focused tasks.",
  uses: ["@ui-sdk/react/dialog", "motion"]
}

const LINK = "https://app.example.com/p/website"

const LEVELS = ["Owner", "Can edit", "Can view"] as const

const ACCESS = TEAM.slice(1, 4).map((member, index) => ({ member, level: LEVELS[index] }))

const copyLink = () => {
  void copyText(LINK, () => toast.success("Link copied", { description: "Anyone with the link can view Website." }))
}

function ShareDialog() {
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
          <div className="flex gap-2">
            <Input readOnly value={LINK} aria-label="Project link" className="min-w-0 flex-1" />
            <Button variant="secondary" onClick={copyLink}>
              <CopyIcon aria-hidden="true" />
              Copy
            </Button>
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium text-fg-muted">People with access</p>
            <ul>
              {ACCESS.map(({ member, level }) => (
                <li key={member.username} className="flex h-14 items-center gap-3">
                  <Avatar name={member.name} src={avatar(member.username)} size="sm" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{member.name}</span>
                    <span className="truncate text-sm text-fg-muted">{member.email}</span>
                  </div>
                  <span className="shrink-0 text-sm text-fg-muted">{level}</span>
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

interface Invite {
  readonly email: string
  readonly role: string
}

const ROLES = ["Member", "Admin", "Viewer"] as const

function InviteDialog() {
  const [open, setOpen] = useState(false)
  const [invites, setInvites] = useState<ReadonlyArray<Invite>>([{ email: "paco@example.com", role: "Member" }])
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<string>("Member")
  const [error, setError] = useState<string | null>(null)

  const changeOpen = useCallback((next: boolean) => {
    setOpen(next)
    if (next) {
      setEmail("")
      setRole("Member")
      setError(null)
    }
  }, [])
  const typeEmail = useCallback((value: string) => {
    setEmail(value)
    setError(null)
  }, [])
  const pickRole = useCallback((event: FormEvent<HTMLSelectElement>) => setRole(event.currentTarget.value), [])
  const submit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const address = email.trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
        setError("Enter an email address like name@company.com")
        return
      }
      if (invites.some((invite) => invite.email === address)) {
        setError(`${address} is already invited`)
        return
      }
      setInvites((list) => [...list, { email: address, role }])
      setOpen(false)
      toast.success("Invite sent", { description: `${address} joins as ${role.toLowerCase()}.` })
    },
    [email, invites, role]
  )

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4">
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger className="self-center">
          <UserPlusIcon aria-hidden="true" />
          Invite teammate
        </DialogTrigger>
        <DialogContent>
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-col">
            <DialogHeader>
              <DialogTitle>Invite a teammate</DialogTitle>
              <DialogDescription>They get an email with a link to join Acme Inc.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <Field invalid={error !== null}>
                <FieldLabel>Email</FieldLabel>
                <Input
                  type="email"
                  value={email}
                  onValueChange={typeEmail}
                  placeholder="name@company.com"
                  autoComplete="off"
                />
                {error ? <FieldError>{error}</FieldError> : null}
              </Field>
              <Field>
                <FieldLabel>Role</FieldLabel>
                <NativeSelect value={role} onChange={pickRole}>
                  {ROLES.map((item) => <NativeSelectOption key={item} value={item}>{item}</NativeSelectOption>)}
                </NativeSelect>
                <FieldDescription>Admins can manage billing and members.</FieldDescription>
              </Field>
            </DialogBody>
            <DialogFooter>
              <DialogClose type="button">Cancel</DialogClose>
              <Button type="submit" size="lg" block>
                Send invite
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ul className="overflow-hidden rounded-xl bg-bg shadow-hairline">
        {invites.map((invite) => (
          <li
            key={invite.email}
            className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-field text-icon">
              <MailIcon aria-hidden="true" className="size-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{invite.email}</span>
            <Badge>{invite.role}</Badge>
          </li>
        ))}
      </ul>
    </div>
  )
}

const changeSlowly = () => Effect.runPromise(Effect.sleep(1500))

function ChangePlan() {
  const [plan, setPlan] = useState<"Pro" | "Team">("Pro")
  const next = plan === "Pro" ? "Team" : "Pro"
  const change = useCallback(async () => {
    await changeSlowly()
    setPlan(next)
    toast.success(`You're on ${next}`, { description: "The new price shows on your next invoice." })
  }, [next])
  return (
    <div className="flex w-full max-w-[400px] items-center gap-3 rounded-xl bg-bg p-4 shadow-hairline">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field text-icon-strong">
        <CreditCardIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{plan} plan</span>
        <span className="text-sm text-fg-muted">{plan === "Pro" ? "$20" : "$40"} per seat each month</span>
      </div>
      <Dialog>
        <DialogTrigger variant="outline">Switch to {next}</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch to {next}?</DialogTitle>
            <DialogDescription>
              The new plan starts today. You will be billed the difference.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose>Cancel</DialogClose>
            <DialogClose variant="primary" action={change}>
              Switch plan
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ChooseReviewers() {
  const [reviewers, setReviewers] = useState<ReadonlyArray<string>>(["leerob", "gaearon"])
  const [draft, setDraft] = useState<ReadonlyArray<string>>(reviewers)
  const sync = useCallback((open: boolean) => {
    if (open) {
      setDraft(reviewers)
    }
  }, [reviewers])
  const toggle = useCallback((username: string, checked: boolean) => {
    setDraft((list) => (checked ? [...list, username] : list.filter((item) => item !== username)))
  }, [])
  const save = useCallback(() => {
    setReviewers(draft)
    toast.success(draft.length === 1 ? "1 reviewer" : `${draft.length} reviewers`, {
      description: "They're notified when a change needs review."
    })
  }, [draft])
  const chosen = TEAM.filter((member) => reviewers.includes(member.username))
  return (
    <div className="flex flex-col items-center gap-4">
      <AvatarGroup max={5} size="sm">
        {chosen.map((member) => (
          <Avatar key={member.username} name={member.name} src={avatar(member.username)} size="sm" />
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
                  <ReviewerRow
                    username={member.username}
                    name={member.name}
                    role={member.role}
                    checked={draft.includes(member.username)}
                    onToggle={toggle}
                  />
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

function ReviewerRow({
  username,
  name,
  role,
  checked,
  onToggle
}: {
  readonly username: string
  readonly name: string
  readonly role: string
  readonly checked: boolean
  readonly onToggle: (username: string, checked: boolean) => void
}) {
  const change = useCallback((value: unknown) => onToggle(username, value === true), [onToggle, username])
  return (
    <Label className="flex h-14 w-full cursor-pointer items-center gap-3 px-4">
      <Checkbox checked={checked} onCheckedChange={change} />
      <Avatar name={name} src={avatar(username)} size="sm" />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="shrink-0 text-sm font-normal text-fg-muted">{role}</span>
    </Label>
  )
}

const PROPS = [
  {
    name: "presentation",
    type: "\"dialog\" | \"sheet\" | \"auto\"",
    default: "\"auto\"",
    description: "Sheet on small touch screens, centered elsewhere."
  },
  {
    name: "dismissible",
    type: "boolean",
    default: "true",
    description: "Escape, outside press and swipe can close it."
  },
  {
    name: "showClose",
    type: "boolean",
    default: "true",
    description: "On DialogContent: the corner close button."
  },
  {
    name: "morph",
    type: "boolean",
    default: "true",
    description: "On DialogContent: animate height to fit the content."
  },
  {
    name: "action",
    type: "(event, details) => unknown",
    description: "On DialogClose: runs first; a Promise keeps the dialog open."
  }
] as const

export default function DialogPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          code={`<Dialog>
  <DialogTrigger variant="secondary"><Share2Icon /> Share</DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Share Website</DialogTitle>
      <DialogDescription>Anyone with the link can view it.</DialogDescription>
    </DialogHeader>
    <DialogBody>
      <Input readOnly value={link} />
      <Button variant="secondary" onClick={copyLink}><CopyIcon /> Copy</Button>
    </DialogBody>
    <DialogFooter>
      <DialogClose>Done</DialogClose>
    </DialogFooter>
  </DialogContent>
</Dialog>`}
        >
          <ShareDialog />
        </Preview>
      </Section>

      <Section title="Form" lead="Submitting closes it and adds the invite.">
        <Preview
          height="lg"
          code={`<Dialog open={open} onOpenChange={setOpen}>
  <DialogTrigger><UserPlusIcon /> Invite teammate</DialogTrigger>
  <DialogContent>
    <form onSubmit={(event) => { event.preventDefault(); invite(); setOpen(false); }}>
      <DialogHeader>…</DialogHeader>
      <DialogBody>
        <Field><FieldLabel>Email</FieldLabel><Input type="email" /></Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose type="button">Cancel</DialogClose>
        <Button type="submit" size="lg" block>Send invite</Button>
      </DialogFooter>
    </form>
  </DialogContent>
</Dialog>`}
        >
          <InviteDialog />
        </Preview>
      </Section>

      <Section title="Steps">
        <Preview
          code={`<DialogContent>\n  <MorphSwap id={step} direction={direction}>\n    <RadioGroup value={answer} onValueChange={choose}>…</RadioGroup>\n  </MorphSwap>\n</DialogContent>`}
        >
          <WorkspaceSetupDialog />
        </Preview>
      </Section>

      <Section title="Async close">
        <Preview code={`<DialogClose variant="primary" action={() => changePlan()}>Switch plan</DialogClose>`}>
          <ChangePlan />
        </Preview>
      </Section>

      <Section
        title="Long content"
        lead="Only the body scrolls."
      >
        <Preview code={`<DialogBody>…a long list…</DialogBody>`}>
          <ChooseReviewers />
        </Preview>
      </Section>

      <Section
        title="Sheet"
        lead="What small touch screens get by default."
      >
        <Preview code={`<Dialog presentation="sheet">…</Dialog>`}>
          <Dialog presentation="sheet">
            <DialogTrigger variant="outline">
              <LinkIcon aria-hidden="true" />
              Open as a sheet
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Share Website</DialogTitle>
                <DialogDescription>Anyone with the link can view it.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose variant="primary" action={copyLink}>
                  <CopyIcon aria-hidden="true" />
                  Copy link
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
