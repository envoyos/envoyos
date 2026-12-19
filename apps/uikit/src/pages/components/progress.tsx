import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { RocketIcon, RotateCcwIcon, UploadIcon, XIcon } from "@envoyos/ui/icons"
import { Progress, ProgressSteps, type Step, type StepStatus } from "@envoyos/ui/progress"
import { toast } from "@envoyos/ui/toast"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Progress",
  group: "Feedback",
  order: 1,
  lead: "Shows how far a task has come.",
  uses: ["@ui-sdk/react/progress", "motion"]
}

const FAILED: readonly [StepStatus, StepStatus, StepStatus] = ["done", "error", "pending"]

const STEPS = [
  { id: "install", label: "Install dependencies", meta: "318 packages" },
  { id: "build", label: "Build the app", meta: "Website" },
  { id: "deploy", label: "Deploy to production", meta: "3 regions" }
] as const

function Deploying() {
  const [done, setDone] = useState(-1)
  const timers = useRef<Array<number>>([])
  const start = useCallback(() => {
    for (const id of timers.current) {
      window.clearTimeout(id)
    }
    setDone(0)
    timers.current = [1400, 2800, 3800].map((at, index) => window.setTimeout(() => setDone(index + 1), at))
    timers.current.push(
      window.setTimeout(
        () => toast.success("Deployed to production", { description: "Website is live in 3 regions." }),
        3800
      )
    )
  }, [])
  useEffect(
    () => () => {
      for (const id of timers.current) {
        window.clearTimeout(id)
      }
    },
    []
  )
  const steps = useMemo<Array<Step>>(
    () =>
      STEPS.map((step, index) => ({
        ...step,
        status: done < 0 ? "pending" : index < done ? "done" : index === done ? "active" : "pending"
      })),
    [done]
  )
  const running = done >= 0 && done < STEPS.length
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4">
      <ProgressSteps steps={steps} />
      <Button block onClick={start} loading={running}>
        <RocketIcon aria-hidden="true" />
        {done >= STEPS.length ? "Deploy again" : "Deploy"}
      </Button>
    </div>
  )
}

function Uploading() {
  const [value, setValue] = useState(0)
  const [running, setRunning] = useState(false)
  const timer = useRef(0)
  const progress = useRef(0)
  const start = useCallback(() => {
    window.clearInterval(timer.current)
    progress.current = 0
    setValue(0)
    setRunning(true)
    timer.current = window.setInterval(() => {
      progress.current = Math.min(100, progress.current + 4 + Math.round(Math.random() * 8))
      setValue(progress.current)
      if (progress.current === 100) {
        window.clearInterval(timer.current)
        setRunning(false)
        toast.success("6 files uploaded", { description: "brand-assets, 48 MB" })
      }
    }, 250)
  }, [])
  const cancel = useCallback(() => {
    window.clearInterval(timer.current)
    setRunning(false)
    setValue(0)
    toast("Upload canceled")
  }, [])
  useEffect(() => () => window.clearInterval(timer.current), [])
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-5">
      <Progress
        value={value}
        label={value >= 100 ? "Uploaded brand-assets" : running ? "Uploading brand-assets" : "brand-assets, 6 files"}
        showValue
      />
      <div className="flex gap-2">
        {running ?
          (
            <Button variant="secondary" onClick={cancel}>
              <XIcon aria-hidden="true" />
              Cancel
            </Button>
          ) :
          (
            <Button onClick={start}>
              <UploadIcon aria-hidden="true" />
              {value >= 100 ? "Upload again" : "Upload"}
            </Button>
          )}
      </div>
    </div>
  )
}

function RetryBuild() {
  const [statuses, setStatuses] = useState(FAILED)
  const timers = useRef<Array<number>>([])
  useEffect(
    () => () => {
      for (const id of timers.current) {
        window.clearTimeout(id)
      }
    },
    []
  )
  const retry = useCallback(() => {
    setStatuses(["done", "active", "pending"])
    timers.current = [
      window.setTimeout(() => setStatuses(["done", "done", "active"]), 1400),
      window.setTimeout(() => {
        setStatuses(["done", "done", "done"])
        toast.success("Deployed on the second try")
      }, 2600)
    ]
  }, [])
  const reset = useCallback(() => setStatuses(FAILED), [])
  const steps = useMemo<Array<Step>>(
    () => STEPS.map((step, index) => ({ ...step, status: statuses[index] ?? "pending" })),
    [statuses]
  )
  const failed = statuses.includes("error")
  const running = statuses.includes("active")
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4">
      <ProgressSteps steps={steps} />
      {failed || running ?
        (
          <Button block onClick={retry} loading={running}>
            <RotateCcwIcon aria-hidden="true" />
            Retry build
          </Button>
        ) :
        (
          <Button block variant="secondary" onClick={reset}>
            Reset
          </Button>
        )}
    </div>
  )
}

const PROPS = [
  { name: "value", type: "number | null", description: "Progress: null is indeterminate." },
  { name: "label", type: "ReactNode", description: "Progress: visible name." },
  {
    name: "showValue",
    type: "boolean",
    default: "false",
    description: "Progress: formatted value on the right."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "Progress: 4, 6 or 10px track."
  },
  {
    name: "tone",
    type: "\"ink\" | \"accent\" | \"valid\" | \"danger\" | \"neutral\"",
    default: "\"accent\"",
    description: "Progress: fill colour. Ink and accent turn green when complete; danger and neutral keep theirs."
  },
  {
    name: "steps",
    type: "Step[]",
    description: "ProgressSteps: id, label, meta and status."
  }
] as const

export default function ProgressPage() {
  return (
    <>
      <Section title="Steps">
        <Preview
          height="lg"
          code={`<ProgressSteps steps={[{ id: "install", label: "Install dependencies", meta: "318 packages", status: "done" }, …]} />`}
        >
          <Deploying />
        </Preview>
      </Section>

      <Section title="Determinate">
        <Preview code={`<Progress value={value} label="Uploading brand-assets" showValue />`}>
          <Uploading />
        </Preview>
      </Section>

      <Section title="Sizes and tones">
        <Preview code={`<Progress value={64} size="lg" tone="ink" />`}>
          <div className="flex w-full max-w-[400px] flex-col gap-6">
            <Progress value={40} size="sm" aria-label="Small, accent" />
            <Progress value={64} size="md" tone="ink" aria-label="Medium, ink" />
            <Progress value={82} size="lg" tone="valid" aria-label="Large, valid" />
            <Progress value={100} label="Upload complete" showValue />
            <Progress value={0} label="Not started" showValue />
            <Progress value={100} tone="danger" label="Sync failed" showValue />
            <Progress value={60} tone="neutral" label="Import canceled" showValue />
          </div>
        </Preview>
      </Section>

      <Section title="A failed step">
        <Preview height="lg" code={`<ProgressSteps steps={[…, { id: "build", status: "error", … }]} />`}>
          <RetryBuild />
        </Preview>
      </Section>

      <Section title="Indeterminate">
        <Preview code={`<Progress value={null} aria-label="Waiting for the server" />`}>
          <div className="flex w-full max-w-[400px] flex-col gap-6">
            <Progress value={null} label="Waiting for the server" />
            <Progress value={null} aria-label="Syncing" size="sm" tone="ink" />
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
