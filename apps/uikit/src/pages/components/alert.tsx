import { Effect } from "effect"
import { useCallback, useMemo, useState } from "react"

import { Alert, type AlertProps } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { PauseIcon, PlayIcon, PlugIcon, RotateCcwIcon, XIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Alert",
  group: "Feedback",
  order: 2,
  lead: "An inline banner for something to know before acting."
}

const wait = (ms: number) => Effect.runPromise(Effect.sleep(ms))

const retryExport = () =>
  toast.promise(() => wait(1600), {
    loading: "Exporting 3 projects…",
    success: { title: "Export ready", description: "Design system, 3 projects, 214 files." },
    error: "Export failed again"
  })

const reload = () => toast.success("Updated to version 2.4", { description: "Your work was kept." })

const finishProfile = () => toast.success("Profile complete", { description: "You can invite teammates now." })

// Sized to the alert's line, like its own icon; a medium button would make a one-line alert taller.
const RETRY = (
  <Button size="sm" variant="outline" onClick={retryExport}>
    Retry
  </Button>
)

const RELOAD = (
  <Button size="sm" variant="outline" onClick={reload}>
    Reload
  </Button>
)

const FINISH = (
  <Button size="sm" variant="primary" onClick={finishProfile}>
    Finish setup
  </Button>
)

const PLUG = <PlugIcon aria-hidden="true" />

interface Notice {
  readonly id: string
  readonly tone: NonNullable<AlertProps["tone"]>
  readonly title: string
  readonly body?: string
}

const NOTICES: ReadonlyArray<Notice> = [
  {
    id: "summaries",
    tone: "info",
    title: "Weekly summaries are off",
    body: "Mentions still arrive. You won't get a Monday email."
  },
  { id: "published", tone: "success", title: "Project published to the website" },
  { id: "trial", tone: "warning", title: "Your trial ends in 2 days" },
  {
    id: "payment",
    tone: "danger",
    title: "Payment failed",
    body: "Your card was declined. Update your payment method and try again."
  },
  { id: "roles", tone: "neutral", title: "Role changes apply the next time a member signs in" }
]

function DismissibleAlerts() {
  const [shown, setShown] = useState(NOTICES)
  const reset = useCallback(() => setShown(NOTICES), [])
  return (
    <div className="flex w-full max-w-[520px] flex-col gap-3">
      {shown.map((notice) => <DismissibleAlert key={notice.id} notice={notice} onDismiss={setShown} />)}
      {shown.length < NOTICES.length ?
        (
          <Button variant="ghost" className="self-center" onClick={reset}>
            <RotateCcwIcon aria-hidden="true" />
            Show all again
          </Button>
        ) :
        null}
    </div>
  )
}

function DismissibleAlert({
  notice,
  onDismiss
}: {
  readonly notice: Notice
  readonly onDismiss: (update: (list: ReadonlyArray<Notice>) => ReadonlyArray<Notice>) => void
}) {
  const dismiss = useCallback(
    () => onDismiss((list) => list.filter((item) => item.id !== notice.id)),
    [notice.id, onDismiss]
  )
  const close = useMemo(
    () => (
      <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={dismiss}>
        <XIcon aria-hidden="true" />
      </Button>
    ),
    [dismiss]
  )
  return (
    <Alert tone={notice.tone} title={notice.title} action={close}>
      {notice.body}
    </Alert>
  )
}

function DeploymentsAlert() {
  const [paused, setPaused] = useState(true)
  const resume = useCallback(() => {
    setPaused(false)
    toast.success("Deployments resumed", { description: "3 queued deploys are starting." })
  }, [])
  const pause = useCallback(() => {
    setPaused(true)
    toast("Deployments paused")
  }, [])
  const action = useMemo(
    () =>
      paused ?
        (
          <Button size="sm" variant="outline" onClick={resume}>
            <PlayIcon aria-hidden="true" />
            Resume
          </Button>
        ) :
        (
          <Button size="sm" variant="outline" onClick={pause}>
            <PauseIcon aria-hidden="true" />
            Pause
          </Button>
        ),
    [pause, paused, resume]
  )
  return paused ?
    <Alert title="Deployments are paused" action={action}>3 deploys are waiting.</Alert> :
    <Alert tone="success" title="Deployments are running" action={action} />
}

function ProfileAlert() {
  const [done, setDone] = useState(false)
  const finish = useCallback(() => {
    setDone(true)
    finishProfile()
  }, [])
  const undo = useCallback(() => setDone(false), [])
  const action = useMemo(
    () =>
      done ?
        (
          <Button size="sm" variant="ghost" onClick={undo}>
            Reset
          </Button>
        ) :
        (
          <Button size="sm" variant="primary" onClick={finish}>
            Finish setup
          </Button>
        ),
    [done, finish, undo]
  )
  return done ?
    <Alert tone="success" title="Your profile is complete" action={action} /> :
    <Alert tone="warning" title="Finish your profile to invite teammates" action={action} />
}

const PROPS = [
  {
    name: "tone",
    type: "\"neutral\" | \"info\" | \"success\" | \"warning\" | \"danger\"",
    default: "\"neutral\"",
    description: "Colour, icon and live-region urgency."
  },
  { name: "title", type: "ReactNode", description: "Bold first line." },
  { name: "icon", type: "ReactNode | false", description: "Replaces the tone icon, or hides it." },
  { name: "action", type: "ReactNode", description: "A button on the right." },
  {
    name: "announce",
    type: "boolean",
    default: "false",
    description: "Makes it a live region, for an alert that appears after load. Danger interrupts; other tones wait."
  }
] as const

export default function AlertPage() {
  return (
    <>
      <Section title="Tones">
        <Preview
          height="xl"
          code={`<Alert
  tone="warning"
  title="Your trial ends in 2 days"
  action={<Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={dismiss}><XIcon /></Button>}
/>`}
        >
          <DismissibleAlerts />
        </Preview>
      </Section>

      <Section title="With an action">
        <Preview
          code={`<Alert tone="warning" title="Finish your profile to invite teammates" action={<Button size="sm" onClick={finish}>Finish setup</Button>} />`}
        >
          <div className="flex w-full max-w-[560px] flex-col gap-3">
            <ProfileAlert />
            <DeploymentsAlert />
          </div>
        </Preview>
      </Section>

      <Section title="Long content and icons">
        <Preview
          height="xl"
          code={`<Alert tone="info" icon={<PlugIcon />} title="…" />\n<Alert tone="danger" icon={false} title="…" />`}
        >
          <div className="flex w-full max-w-[280px] flex-col gap-3">
            <Alert tone="danger" title="Export failed for 3 projects in the Design system workspace" action={RETRY}>
              The session expired before the export finished. Sign in again, then retry from the exports list. Nothing
              was exported twice.
            </Alert>
            <Alert tone="info" icon={PLUG} title="A new version is available" action={RELOAD} />
            <Alert tone="warning" title="Finish your profile to invite teammates" action={FINISH} />
            <Alert tone="success" icon={false} title="Without an icon">
              For a dense list where the tint already says it.
            </Alert>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
