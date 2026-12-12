import { type ChangeEvent, type FormEvent, useCallback, useMemo, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { InputAddon, InputClear, InputGroup, InputGroupInput, InputIcon } from "@envoyos/tide-ui/input"
import { Item, ItemGroup } from "@envoyos/tide-ui/item"
import { toast } from "@envoyos/tide-ui/toast"
import {
  AtSignIcon,
  CheckIcon,
  CopyIcon,
  FolderIcon,
  GlobeIcon,
  LinkIcon,
  MailIcon,
  SearchIcon,
  XIcon
} from "lucide-react"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, PROJECTS, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Input group",
  group: "Forms",
  order: 2,
  lead: "Icons, text and buttons inside one input.",
  uses: ["@ui-sdk/react/input", "torph"]
}

const PROPS = [
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "On InputGroup: matches Input sizes."
  },
  {
    name: "InputGroupInput",
    type: "component",
    description: "A bare input that fills the remaining width."
  },
  {
    name: "InputAddon",
    type: "component",
    description: "Quiet text, like a unit after a number."
  },
  { name: "InputIcon", type: "component", description: "A leading icon that darkens on focus." },
  {
    name: "InputClear",
    type: "component",
    description: "Pops in while there is text; empties and refocuses the input."
  }
] as const

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const INVITE_LINK = "https://app.example.com/join/8f2c41d0"

interface Invitee {
  readonly email: string
  readonly name: string
  readonly username?: string
  readonly role: string
}

const STARTING_TEAM: ReadonlyArray<Invitee> = TEAM.slice(0, 2).map((member) => ({
  email: member.email,
  name: member.name,
  username: member.username,
  role: member.username === "rauchg" ? "Owner" : "Member"
}))

function ProjectSearch() {
  const [query, setQuery] = useState("design")
  const change = useCallback((value: string) => setQuery(value), [])
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return PROJECTS.filter((project) => `${project.name} ${project.description}`.toLowerCase().includes(needle))
  }, [query])
  return (
    <div className="flex w-full max-w-96 flex-col gap-3">
      <InputGroup>
        <InputIcon>
          <SearchIcon />
        </InputIcon>
        <InputGroupInput
          value={query}
          onValueChange={change}
          placeholder="Search projects"
          aria-label="Search projects"
        />
        <InputClear />
      </InputGroup>
      <p aria-live="polite" className="px-1 text-[13px] text-fg-subtle">
        {matches.length === 1 ? "1 project" : `${matches.length} projects`}
      </p>
      {matches.length === 0 ?
        <p className="rounded-xl bg-field px-4 py-6 text-center text-sm text-fg-muted">No projects match “{query}”</p> :
        (
          <ItemGroup>
            {matches.map((project) => (
              <ProjectRow
                key={project.id}
                name={project.name}
                description={project.description}
                members={project.members}
              />
            ))}
          </ItemGroup>
        )}
    </div>
  )
}

const FOLDER = <FolderIcon aria-hidden="true" className="size-5 text-icon" />

function ProjectRow({
  name,
  description,
  members
}: {
  readonly name: string
  readonly description: string
  readonly members: number
}) {
  const count = useMemo(
    () => <span className="text-[13px] text-fg-subtle tabular-nums">{members} members</span>,
    [members]
  )
  return <Item size="sm" media={FOLDER} title={name} description={description} actions={count} />
}

function InviteByEmail() {
  const [email, setEmail] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [people, setPeople] = useState<ReadonlyArray<Invitee>>(STARTING_TEAM)
  const change = useCallback((value: string) => {
    setEmail(value)
    setError(null)
  }, [])
  const invite = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const clean = email.trim().toLowerCase()
      if (!EMAIL.test(clean)) {
        setError("Enter an email like name@example.com")
        return
      }
      if (people.some((person) => person.email === clean)) {
        setError(`${clean} is already on the team`)
        return
      }
      setPeople((current) => [...current, { email: clean, name: clean.split("@")[0] ?? clean, role: "Invited" }])
      setEmail("")
      toast.success(`Invite sent to ${clean}`)
    },
    [email, people]
  )
  const remove = useCallback((target: string) => {
    setPeople((current) => current.filter((person) => person.email !== target))
  }, [])
  return (
    <form onSubmit={invite} noValidate className="flex w-full max-w-[440px] flex-col gap-4">
      <Field invalid={error !== null}>
        <FieldLabel>Invite teammates</FieldLabel>
        <InputGroup className="pe-1">
          <InputIcon>
            <MailIcon />
          </InputIcon>
          <InputGroupInput
            type="email"
            value={email}
            onValueChange={change}
            placeholder="name@example.com"
            autoComplete="off"
          />
          <Button type="submit" className="rounded-[10px]">
            Invite
          </Button>
        </InputGroup>
        {error === null ?
          <FieldDescription>They get an email with a link to join.</FieldDescription> :
          <FieldError>{error}</FieldError>}
      </Field>
      <ItemGroup>
        {people.map((person) => <InviteeRow key={person.email} person={person} onRemove={remove} />)}
      </ItemGroup>
    </form>
  )
}

function InviteeRow({ person, onRemove }: { readonly person: Invitee; readonly onRemove: (email: string) => void }) {
  const remove = useCallback(() => onRemove(person.email), [onRemove, person.email])
  const owner = person.role === "Owner"
  const face = useMemo(
    () => <Avatar name={person.name} {...(person.username ? { src: avatar(person.username) } : {})} />,
    [person.name, person.username]
  )
  const actions = useMemo(
    () => (
      <>
        <Badge tone={person.role === "Invited" ? "info" : "neutral"} size="sm">{person.role}</Badge>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${person.name}`}
          disabled={owner}
          onClick={remove}
        >
          <XIcon />
        </Button>
      </>
    ),
    [owner, person.name, person.role, remove]
  )
  return <Item size="sm" media={face} title={person.name} description={person.email} actions={actions} />
}

function ShareLink() {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(
    () =>
      navigator.clipboard.writeText(INVITE_LINK).then(
        () => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        },
        () => toast.error("Couldn't copy the link. Select it and copy it by hand.")
      ),
    []
  )
  return (
    <Field className="max-w-[440px]">
      <FieldLabel>Invite link</FieldLabel>
      <InputGroup className="pe-1">
        <InputIcon>
          <LinkIcon />
        </InputIcon>
        <InputGroupInput readOnly value={INVITE_LINK} className="text-fg-muted" />
        <Button variant="outline" className="rounded-[10px]" onClick={copy}>
          {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          <TextMorph>{copied ? "Copied" : "Copy"}</TextMorph>
        </Button>
      </InputGroup>
      <FieldDescription>Anyone with the link can join as a member until Friday.</FieldDescription>
    </Field>
  )
}

export default function InputGroupPage() {
  // Digits only: anything else typed or pasted is dropped as it arrives.
  const [rateLimit, setRateLimit] = useState("")
  const typeRateLimit = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setRateLimit(event.target.value.replace(/\D/g, "")),
    []
  )
  return (
    <>
      <Section title="Suffix">
        <Preview
          code={`<InputGroup>
  <InputGroupInput
    inputMode="numeric"
    value={value}
    onChange={(event) => setValue(event.target.value.replace(/\\D/g, ""))}
  />
  <InputAddon>requests a minute</InputAddon>
</InputGroup>`}
        >
          <Field className="max-w-96">
            <FieldLabel>Rate limit</FieldLabel>
            <InputGroup>
              <InputGroupInput
                placeholder="120"
                inputMode="numeric"
                aria-label="Rate limit"
                value={rateLimit}
                onChange={typeRateLimit}
              />
              <InputAddon>requests a minute</InputAddon>
            </InputGroup>
            <FieldDescription>Requests over the limit get a 429 and a retry time.</FieldDescription>
          </Field>
        </Preview>
      </Section>

      <Section title="Icon and clear">
        <Preview
          height="lg"
          code={`<InputGroup>
  <InputIcon><SearchIcon /></InputIcon>
  <InputGroupInput value={query} onValueChange={setQuery} placeholder="Search projects" />
  <InputClear />
</InputGroup>`}
        >
          <ProjectSearch />
        </Preview>
      </Section>

      <Section title="With a button">
        <Preview
          height="lg"
          code={`<form onSubmit={invite}>
  <InputGroup className="pe-1">
    <InputIcon><MailIcon /></InputIcon>
    <InputGroupInput type="email" placeholder="name@example.com" />
    <Button type="submit" className="rounded-[10px]">Invite</Button>
  </InputGroup>
</form>

<InputGroup className="pe-1">
  <InputIcon><LinkIcon /></InputIcon>
  <InputGroupInput readOnly value={link} />
  <Button variant="outline" className="rounded-[10px]" onClick={copy}>Copy</Button>
</InputGroup>`}
        >
          <div className="flex w-full max-w-[440px] flex-col gap-8">
            <InviteByEmail />
            <ShareLink />
          </div>
        </Preview>
      </Section>

      <Section title="Prefix and sizes">
        <Preview>
          <div className="flex w-full max-w-96 flex-col gap-4">
            <InputGroup size="sm">
              <InputAddon>https://</InputAddon>
              <InputGroupInput placeholder="example.com" aria-label="Website, small" />
            </InputGroup>
            <InputGroup>
              <InputIcon>
                <GlobeIcon />
              </InputIcon>
              <InputAddon>https://</InputAddon>
              <InputGroupInput placeholder="example.com" aria-label="Website" />
            </InputGroup>
            <InputGroup size="lg">
              <InputGroupInput placeholder="0.00" inputMode="decimal" className="tabular" aria-label="Amount" />
              <InputAddon>USD</InputAddon>
            </InputGroup>
          </div>
        </Preview>
      </Section>

      <Section title="States">
        <Preview>
          <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
            <Field invalid>
              <FieldLabel>Username</FieldLabel>
              <InputGroup>
                <InputAddon>@</InputAddon>
                <InputGroupInput defaultValue="evan you" />
                <InputClear />
              </InputGroup>
              <FieldError>Usernames can't contain spaces</FieldError>
            </Field>
            <Field disabled>
              <FieldLabel>Disabled</FieldLabel>
              <InputGroup>
                <InputAddon>@</InputAddon>
                <InputGroupInput defaultValue="admin" />
              </InputGroup>
            </Field>
            <Field>
              <FieldLabel>Read-only</FieldLabel>
              <InputGroup>
                <InputIcon>
                  <AtSignIcon />
                </InputIcon>
                <InputGroupInput readOnly defaultValue="rauchg" />
              </InputGroup>
            </Field>
            <Field>
              <FieldLabel>Long value with clear</FieldLabel>
              <InputGroup>
                <InputIcon>
                  <SearchIcon />
                </InputIcon>
                <InputGroupInput defaultValue="design tokens spacing scale radius typography motion" />
                <InputClear />
              </InputGroup>
            </Field>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
