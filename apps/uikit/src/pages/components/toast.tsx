import { Effect } from "effect"
import { useCallback, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { ArchiveIcon, CircleDotIcon, FileTextIcon, RotateCcwIcon, SaveIcon, UsersIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Toast",
  group: "Overlays",
  order: 7,
  lead: "Short messages that fade on their own.",
  uses: ["@ui-sdk/react/toast", "motion", "web-haptics"]
}

const wait = (ms: number) => Effect.runPromise(Effect.sleep(ms))

let attempt = 0

const showDefault = () => toast("Link copied")
const showSuccess = () => toast.success("Invite sent", { description: "To lee@example.com for the Website project" })
const showInfo = () => toast.info("Sync catches up in a minute")
const showWarning = () => toast.warning("Storage is almost full")
const showError = () => toast.error("Couldn't export the report", { description: "The server timed out. Try again." })

const buildReport = () =>
  toast.promise(() => wait(2000), {
    loading: "Building the report…",
    success: { title: "Report ready", description: "12 pages, ready to download." },
    error: "Report failed"
  })

const flakySave = async () => {
  attempt += 1
  await wait(1500)
  if (attempt % 2 === 1) {
    throw new Error("Network error")
  }
}

const saveSettings = () =>
  toast.promise(flakySave, {
    loading: "Saving settings…",
    success: "Settings saved",
    error: {
      title: "Couldn't save settings",
      description: "Check your connection and try again.",
      action: { label: "Retry", onAction: saveSettings }
    }
  })

const syncNow = () =>
  toast.promise(() => wait(1500), {
    loading: "Syncing 3 projects…",
    success: "Everything is up to date",
    error: "Sync failed"
  })

const showLong = () =>
  toast.info("Sync is catching up on Website, Mobile app and Analytics", {
    description: "The last sync was interrupted, so the next update may arrive a few minutes later than usual today.",
    action: { label: "Sync all projects", onAction: syncNow }
  })

interface Task {
  readonly id: string
  readonly title: string
  readonly project: string
}

const TASKS: ReadonlyArray<Task> = [
  { id: "t1", title: "Fix the pricing table on mobile", project: "Website" },
  { id: "t2", title: "Write the 2.0 release notes", project: "Docs" },
  { id: "t3", title: "Rotate the staging API keys", project: "Billing" }
]

function ArchiveTasks() {
  const [tasks, setTasks] = useState(TASKS)
  const reset = useCallback(() => setTasks(TASKS), [])
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <ul className="overflow-hidden rounded-xl bg-bg shadow-hairline">
        {tasks.map((task) => <TaskRow key={task.id} task={task} onChange={setTasks} />)}
        {tasks.length === 0
          ? <li className="flex h-14 items-center justify-center text-fg-muted">All caught up</li>
          : null}
      </ul>
      {tasks.length < TASKS.length ?
        (
          <Button variant="ghost" className="self-center" onClick={reset}>
            <RotateCcwIcon aria-hidden="true" />
            Reset
          </Button>
        ) :
        null}
    </div>
  )
}

function TaskRow({
  task,
  onChange
}: {
  readonly task: Task
  readonly onChange: (update: (tasks: ReadonlyArray<Task>) => ReadonlyArray<Task>) => void
}) {
  const archive = useCallback(() => {
    onChange((list) => list.filter((item) => item.id !== task.id))
    toast("Task archived", {
      description: task.title,
      action: {
        label: "Undo",
        // Back in its original place, among whatever is still listed.
        onAction: () =>
          onChange((list) => TASKS.filter((item) => item.id === task.id || list.some((kept) => kept.id === item.id)))
      }
    })
  }, [onChange, task])
  return (
    <li className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]">
      <CircleDotIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
      <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
      <span className="shrink-0 text-sm text-fg-muted">{task.project}</span>
      <Button variant="ghost" size="icon" aria-label={`Archive ${task.title}`} onClick={archive}>
        <ArchiveIcon aria-hidden="true" />
      </Button>
    </li>
  )
}

const burst = () => {
  toast("Lee Robinson joined the workspace")
  window.setTimeout(() => toast("Guillermo Rauch joined the workspace"), 250)
  window.setTimeout(() => toast("Dan Abramov joined the workspace"), 500)
  window.setTimeout(() => toast.success("3 new members"), 750)
}

const PROPS = [
  {
    name: "toast(title, options)",
    type: "→ id",
    description: "Also toast.success / info / warning / error / loading."
  },
  {
    name: "toast.promise(fn, { loading, success, error })",
    type: "→ id",
    description: "One toast that updates as the promise settles."
  },
  { name: "description", type: "ReactNode", description: "A second, quieter line." },
  {
    name: "action",
    type: "{ label, onAction }",
    description: "A button on the toast."
  },
  {
    name: "duration",
    type: "number",
    default: "4000",
    description: "Infinity keeps it until dismissed."
  },
  {
    name: "side / align",
    type: "\"bottom\" | \"top\" / \"start\" | \"center\" | \"end\"",
    default: "\"bottom\" / \"center\"",
    description: "On Toaster."
  },
  {
    name: "maxVisible",
    type: "number",
    default: "3",
    description: "On Toaster: the rest wait, timers paused."
  }
] as const

export default function ToastPage() {
  return (
    <>
      <Section title="Types">
        <Preview
          code={`toast("Link copied");\ntoast.success("Invite sent", { description: "To lee@example.com for the Website project" });\ntoast.error("Couldn't export the report");`}
        >
          <Button variant="secondary" onClick={showDefault}>
            Default
          </Button>
          <Button variant="secondary" onClick={showSuccess}>
            Success
          </Button>
          <Button variant="secondary" onClick={showInfo}>
            Info
          </Button>
          <Button variant="secondary" onClick={showWarning}>
            Warning
          </Button>
          <Button variant="secondary" onClick={showError}>
            Error
          </Button>
          <Button variant="secondary" onClick={showLong}>
            Long text
          </Button>
        </Preview>
      </Section>

      <Section title="Promise">
        <Preview
          code={`toast.promise(buildReport, {
  loading: "Building the report…",
  success: "Report ready",
  error: "Report failed",
});`}
        >
          <Button onClick={buildReport}>
            <FileTextIcon aria-hidden="true" />
            Build report
          </Button>
          <Button variant="outline" onClick={saveSettings}>
            <SaveIcon aria-hidden="true" />
            Save settings, fails first
          </Button>
        </Preview>
      </Section>

      <Section title="Action">
        <Preview
          height="lg"
          code={`toast("Task archived", { description: task.title, action: { label: "Undo", onAction: restore } });`}
        >
          <ArchiveTasks />
        </Preview>
      </Section>

      <Section title="Stacking">
        <Preview code={`<Toaster maxVisible={3} />`}>
          <Button variant="secondary" onClick={burst}>
            <UsersIcon aria-hidden="true" />
            Three joins in a row
          </Button>
        </Preview>
        <Note>Short messages fit their text. On narrow screens the action wraps below the message.</Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
