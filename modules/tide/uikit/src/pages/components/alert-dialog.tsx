import { useCallback, useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogHoldAction,
  AlertDialogTitle,
  AlertDialogTrigger,
  createConfirm
} from "@envoyos/tide-ui/alert-dialog"
import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { Meter } from "@envoyos/tide-ui/meter"
import { toast } from "@envoyos/tide-ui/toast"
import { EraserIcon, FolderIcon, KeyRoundIcon, PauseIcon, PlayIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, type Member, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Alert dialog",
  group: "Overlays",
  order: 2,
  lead: "Asks before something you can't take back.",
  uses: ["@ui-sdk/react/alert-dialog", "torph", "web-haptics"]
}

const TRASH = <Trash2Icon aria-hidden="true" />
const PAUSE = <PauseIcon aria-hidden="true" />
const ERASE = <EraserIcon aria-hidden="true" />
const KEY = <KeyRoundIcon aria-hidden="true" />

const ROW = "flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"

function ProjectActions() {
  const [deleted, setDeleted] = useState(false)
  const [paused, setPaused] = useState(false)
  const restore = useCallback(() => setDeleted(false), [])
  const remove = useCallback(() => {
    setDeleted(true)
    toast("Billing deleted", { action: { label: "Undo", onAction: restore } })
  }, [restore])
  const pause = useCallback(() => {
    setPaused(true)
    toast.info("Billing paused", { description: "Invoices keep going out." })
  }, [])
  const resume = useCallback(() => {
    setPaused(false)
    toast.success("Billing resumed")
  }, [])

  if (deleted) {
    return (
      <div className="flex w-full max-w-[440px] items-center justify-between gap-3 rounded-xl bg-bg-2 px-4 py-3 text-fg-muted shadow-hairline">
        Billing was deleted.
        <Button variant="ghost" onClick={restore}>
          <RotateCcwIcon aria-hidden="true" />
          Restore
        </Button>
      </div>
    )
  }

  return (
    <div className="flex w-full max-w-[440px] flex-wrap items-center gap-3 rounded-xl bg-bg p-4 shadow-hairline">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field text-icon-strong">
        <FolderIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">Billing</span>
        <span className="text-sm text-fg-muted">Invoices and payouts, 6 members</span>
      </div>
      <Badge tone={paused ? "paused" : "live"} dot>
        {paused ? "Paused" : "Live"}
      </Badge>
      <div className="flex w-full justify-end gap-2">
        {paused ?
          (
            <Button variant="secondary" onClick={resume}>
              <PlayIcon aria-hidden="true" />
              Resume
            </Button>
          ) :
          (
            <AlertDialog>
              <AlertDialogTrigger variant="secondary">
                <PauseIcon aria-hidden="true" />
                Pause
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader tone="warning" icon={PAUSE}>
                  <AlertDialogTitle>Pause the Billing project?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Invoices keep going out. You can resume any time.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogAction variant="primary" action={pause}>Pause</AlertDialogAction>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        <AlertDialog>
          <AlertDialogTrigger>
            <Trash2Icon aria-hidden="true" />
            Delete
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader icon={TRASH}>
              <AlertDialogTitle>Delete this project?</AlertDialogTitle>
              <AlertDialogDescription>
                Billing and its 48 tasks are gone for good.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction action={remove}>Delete</AlertDialogAction>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}

const STORAGE = { used: 3.4, files: 1204 } as const
const GIGABYTES = (value: number) => `${value} of 5 GB`

function EraseData() {
  const [erased, setErased] = useState(false)
  const erase = useCallback(() => {
    setErased(true)
    toast.success("Website data erased", { description: `${STORAGE.files.toLocaleString("en")} files removed.` })
  }, [])
  const refill = useCallback(() => setErased(false), [])
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4 rounded-xl bg-bg p-4 shadow-hairline">
      <Meter
        value={erased ? 0 : STORAGE.used}
        max={5}
        label="Website storage"
        format={GIGABYTES}
      />
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-fg-muted">
          {erased ? "No files" : `${STORAGE.files.toLocaleString("en")} files`}
        </span>
        {erased ?
          (
            <Button variant="ghost" onClick={refill}>
              <RotateCcwIcon aria-hidden="true" />
              Reset
            </Button>
          ) :
          (
            <AlertDialog>
              <AlertDialogTrigger>
                <EraserIcon aria-hidden="true" />
                Erase data
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader icon={ERASE}>
                  <AlertDialogTitle>Erase all data in Website?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Every file, comment and activity entry goes. Your account stays untouched.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogHoldAction
                    label="Hold to erase"
                    holdingLabel="Keep holding"
                    doneLabel="Erased"
                    onConfirm={erase}
                  />
                  <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
      </div>
    </div>
  )
}

interface ApiKey {
  readonly id: string
  readonly name: string
  readonly hint: string
  readonly used: string
}

const KEYS: ReadonlyArray<ApiKey> = [
  { id: "key_1", name: "Production", hint: "sk_live_…4f2a", used: "Used 2 minutes ago" },
  { id: "key_2", name: "Staging", hint: "sk_test_…91bc", used: "Used yesterday" },
  { id: "key_3", name: "CI", hint: "sk_test_…0d7e", used: "Never used" }
]

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function ApiKeys() {
  const [keys, setKeys] = useState(KEYS)
  const reset = useCallback(() => setKeys(KEYS), [])
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <ul className="overflow-hidden rounded-xl bg-bg shadow-hairline">
        {keys.map((key) => <ApiKeyRow key={key.id} apiKey={key} onRevoked={setKeys} />)}
        {keys.length === 0
          ? <li className="flex h-14 items-center justify-center text-fg-muted">No API keys</li>
          : null}
      </ul>
      {keys.length < KEYS.length ?
        (
          <Button variant="ghost" className="self-center" onClick={reset}>
            Reset
          </Button>
        ) :
        null}
    </div>
  )
}

function ApiKeyRow({
  apiKey,
  onRevoked
}: {
  readonly apiKey: ApiKey
  readonly onRevoked: (update: (keys: ReadonlyArray<ApiKey>) => ReadonlyArray<ApiKey>) => void
}) {
  const revoke = useCallback(async () => {
    await wait(1400)
    onRevoked((list) => list.filter((item) => item.id !== apiKey.id))
    toast.success(`${apiKey.name} key revoked`)
  }, [apiKey, onRevoked])
  return (
    <li className={ROW}>
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-field text-icon-strong [&_svg]:size-4">
        {KEY}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">
          {apiKey.name} <span className="font-mono text-[13px] font-normal text-fg-muted">{apiKey.hint}</span>
        </span>
        <span className="truncate text-sm text-fg-muted">{apiKey.used}</span>
      </div>
      <AlertDialog>
        <AlertDialogTrigger variant="ghost" className="text-danger-fg">Revoke</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader icon={KEY}>
            <AlertDialogTitle>Revoke the {apiKey.name} key?</AlertDialogTitle>
            <AlertDialogDescription>Apps that use it stop working right away.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction action={revoke}>Revoke</AlertDialogAction>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  )
}

const ask = createConfirm<{ readonly name: string }>()

const MEMBERS = TEAM.slice(2, 5)

function ConfirmFromCode() {
  const [members, setMembers] = useState<ReadonlyArray<Member>>(MEMBERS)
  const reset = useCallback(() => setMembers(MEMBERS), [])
  return (
    <div className="flex w-full max-w-[360px] flex-col gap-3">
      <ul className="overflow-hidden rounded-xl bg-bg shadow-card">
        {members.map((member) => <MemberRow key={member.username} member={member} onRemoved={setMembers} />)}
        {members.length === 0 ?
          (
            <li className="flex h-14 items-center justify-center text-[15px] text-fg-muted">
              No members
            </li>
          ) :
          null}
      </ul>
      {members.length < MEMBERS.length ?
        (
          <Button variant="ghost" className="self-center" onClick={reset}>
            Reset
          </Button>
        ) :
        null}
      <AlertDialog controller={ask.controller}>
        <AlertDialogContent>
          <ConfirmBody />
          <AlertDialogFooter>
            <AlertDialogAction>Remove</AlertDialogAction>
            <AlertDialogCancel>Keep</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ConfirmBody() {
  return (
    <AlertDialogHeader icon={TRASH}>
      <AlertDialogTitle>Remove this member?</AlertDialogTitle>
      <AlertDialogDescription>
        They lose access to every project, and their open tasks become unassigned.
      </AlertDialogDescription>
    </AlertDialogHeader>
  )
}

function MemberRow({
  member,
  onRemoved
}: {
  readonly member: Member
  readonly onRemoved: (update: (members: ReadonlyArray<Member>) => ReadonlyArray<Member>) => void
}) {
  const remove = useCallback(async () => {
    if (!(await ask({ name: member.name }))) {
      return
    }
    onRemoved((list) => list.filter((item) => item.username !== member.username))
    toast(`${member.name} removed`, {
      action: {
        label: "Undo",
        onAction: () =>
          onRemoved((list) => list.some((item) => item.username === member.username) ? list : [...list, member])
      }
    })
  }, [member, onRemoved])
  return (
    <li className={ROW}>
      <Avatar name={member.name} src={avatar(member.username)} size="sm" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{member.name}</span>
        <span className="truncate text-sm text-fg-muted">{member.role}</span>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="text-icon hover:text-danger"
        aria-label={`Remove ${member.name}`}
        onClick={remove}
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
    </li>
  )
}

const PROPS = [
  {
    name: "AlertDialogHeader.icon",
    type: "ReactNode",
    description: "Shown in a tinted circle that pops in."
  },
  {
    name: "AlertDialogHeader.tone",
    type: "\"danger\" | \"warning\" | \"neutral\"",
    default: "\"danger\"",
    description: "Tint behind the icon."
  },
  {
    name: "AlertDialogAction.value",
    type: "string",
    default: "\"confirm\"",
    description: "What createConfirm() resolves true for."
  },
  {
    name: "AlertDialogAction.action",
    type: "(event, details) => unknown",
    description: "Runs first; a Promise keeps it open."
  },
  {
    name: "AlertDialogHoldAction.onConfirm",
    type: "() => void",
    description: "Runs once the 1.5s hold completes, then the dialog closes."
  },
  {
    name: "AlertDialogHoldAction.label",
    type: "string",
    default: "\"Hold to confirm\"",
    description: "Morphs to holdingLabel and doneLabel."
  },
  {
    name: "dismissible",
    type: "boolean",
    default: "true",
    description: "Escape closes it. An outside press never does."
  }
] as const

export default function AlertDialogPage() {
  return (
    <>
      <Section title="Destructive confirm">
        <Preview
          code={`<AlertDialog>
  <AlertDialogTrigger><Trash2Icon /> Delete</AlertDialogTrigger>
  <AlertDialogContent>
    <AlertDialogHeader icon={<Trash2Icon />}>
      <AlertDialogTitle>Delete this project?</AlertDialogTitle>
      <AlertDialogDescription>Billing and its 48 tasks are gone for good.</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogAction action={deleteProject}>Delete</AlertDialogAction>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>`}
        >
          <ProjectActions />
        </Preview>
      </Section>

      <Section
        title="Hold to confirm"
        lead="For answers that can't be undone. Hold to confirm."
      >
        <Preview
          code={`<AlertDialogHoldAction label="Hold to erase" holdingLabel="Keep holding" doneLabel="Erased" onConfirm={erase} />`}
        >
          <EraseData />
        </Preview>
      </Section>

      <Section
        title="Async action"
        lead="A Promise keeps the dialog open while pending."
      >
        <Preview
          height="lg"
          code={`<AlertDialogAction action={() => revokeKey(key.id)}>Revoke</AlertDialogAction>`}
        >
          <ApiKeys />
        </Preview>
      </Section>

      <Section title="Confirm from code">
        <Preview
          height="lg"
          code={`const ask = createConfirm<{ name: string }>();

async function remove(member: Member) {
  if (await ask({ name: member.name })) removeMember(member);
}

<AlertDialog controller={ask.controller}>…</AlertDialog>`}
        >
          <ConfirmFromCode />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
