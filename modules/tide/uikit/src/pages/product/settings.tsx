import { useCallback, useMemo, useState } from "react"

import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { Switch } from "@envoyos/tide-ui/switch"
import { StackedColumns } from "@envoyos/tide-ui/tide/charts/stacked-columns"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { CopyField } from "@envoyos/tide-ui/tide/settings/copy-field"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { UsageBar, type UsagePart } from "@envoyos/tide-ui/tide/settings/usage-bar"
import { BotIcon, EllipsisIcon, KeyRoundIcon, MoonIcon, PlusIcon, PuzzleIcon, SparklesIcon } from "lucide-react"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import { DemoBar, retry, useDemoState } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Settings",
  group: "Settings",
  order: 1,
  lead:
    "A card per subject (its title and one line, an action level with the title) and a row per setting, with what it offers on the right.",
  uses: ["motion", "usehooks-ts", "skullet"]
}

const AGENT = <BotIcon />
const EXTENSION = <PuzzleIcon />
const QUIET = <MoonIcon />
const NEW_DEVICE = (
  <Button variant="outline" size="sm">
    <PlusIcon aria-hidden="true" />
    New device
  </Button>
)
const MENU = (
  <Button variant="ghost" size="icon-sm" aria-label="More" className="text-icon">
    <EllipsisIcon aria-hidden="true" />
  </Button>
)
const DEVICES = [
  { name: "Claude on the laptop", line: "Reads and writes, used 2 hours ago.", icon: AGENT, fresh: false },
  { name: "Chrome on macOS", line: "Reads, uploads captures and asks tide, never used.", icon: EXTENSION, fresh: true }
] as const

function DeviceRows({ devices }: { readonly devices: typeof DEVICES }) {
  return devices.map((device) => (
    <SettingsRow
      key={device.name}
      icon={device.icon}
      title={
        <>
          <span className="truncate">{device.name}</span>
          {device.fresh ? <Badge tone="neutral" size="sm">New</Badge> : null}
        </>
      }
      description={device.line}
    >
      {MENU}
    </SettingsRow>
  ))
}

const renderDevices = (devices: typeof DEVICES) => <DeviceRows devices={devices} />

function CardStates() {
  const [state, control] = useDemoState()
  const [quiet, setQuiet] = useState(true)
  const toggle = useCallback((on: boolean) => setQuiet(on), [])
  return (
    <div className="flex w-full max-w-[680px] flex-col gap-3">
      <DemoBar>{control}</DemoBar>
      <SettingsSection
        title="Devices"
        description="Tokens that let the extension and your agents reach tide."
        action={NEW_DEVICE}
      >
        {state === "error" ?
          <LoadProblem onRetry={retry} className="my-3">Couldn't load your devices.</LoadProblem> :
          state === "empty" ?
          (
            <p className="py-5 text-[14px] text-fg-muted">
              No devices yet. Make one for the extension, then one for each agent.
            </p>
          ) :
          (
            <Skeleton data={state === "loading" ? undefined : DEVICES} sample={DEVICES} label="Loading devices">
              {renderDevices}
            </Skeleton>
          )}
        <SettingsRow icon={QUIET} title="Quiet hours" description="Nothing arrives between these times.">
          <Switch aria-label="Quiet hours" checked={quiet} onCheckedChange={toggle} />
        </SettingsRow>
      </SettingsSection>
    </div>
  )
}

const CONFIG = JSON.stringify({ mcpServers: { workspace: { type: "http", url: "https://tide.example/mcp" } } }, null, 2)

function Usage() {
  const [full, setFull] = useState(false)
  const flip = useCallback(() => setFull((was) => !was), [])
  const parts = useMemo<ReadonlyArray<UsagePart>>(() => [
    { key: "drafts", label: "Draft images", value: (full ? 210 : 42) * 1024 * 1024, colour: "var(--color-chart-1)" },
    {
      key: "posts",
      label: "Your posts' images",
      value: (full ? 790 : 260) * 1024 * 1024,
      colour: "var(--color-chart-2)"
    }
  ], [full])
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <DemoBar>
        <Button variant="ghost" size="xs" onClick={flip}>{full ? "Show some used" : "Show nearly full"}</Button>
      </DemoBar>
      <SettingsSection title="Storage" description="Images tide keeps for you, privately.">
        <div className="py-4">
          <UsageBar parts={parts} limit={1024 * 1024 * 1024} />
        </div>
      </SettingsSection>
    </div>
  )
}

const SPARKLES = <SparklesIcon />
const KEY = <KeyRoundIcon />
const USD = new Intl.NumberFormat("en", { style: "currency", currency: "USD" })
const dollars = (micros: number) => USD.format(micros / 1_000_000)
const SERIES = [
  { slot: 1, label: "For you" },
  { slot: 2, label: "Between cycles" },
  { slot: 3, label: "In the background" }
] as const
const DAYS = Array.from({ length: 30 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 10, 12 + index))
  const wobble = 0.6 + ((index * 37) % 10) / 12
  return {
    key: String(index),
    label: date.toUTCString().slice(0, 11),
    tick: date.toUTCString().slice(5, 11),
    parts: { 1: Math.round(420_000 * wobble), 2: index % 9 === 0 ? 320_000 : 18_000, 3: 6_000 }
  }
})
const JOBS = [
  { label: "Ask tide", words: "On", on: true, later: false, line: "Answers what you ask about a post." },
  { label: "Tags for your posts", words: "Paused until midnight UTC", on: true, later: false, line: "Nightly." },
  { label: "Reply windows", words: "Coming later", on: false, later: true, line: "Spots a fresh post to answer." }
] as const

function AiRows() {
  const [key, setKey] = useState(true)
  const flip = useCallback(() => setKey((was) => !was), [])
  const today = useMemo<ReadonlyArray<UsagePart>>(
    () => [{ key: "today", label: "Spent today", value: 6_560_000, colour: "var(--color-chart-1)" }],
    []
  )
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-3">
      <DemoBar>
        <Button variant="ghost" size="xs" onClick={flip}>{key ? "Show without a key" : "Show with a key"}</Button>
      </DemoBar>
      <SettingsSection title="Models" description="Ask tide and the jobs below run on the server's models.">
        <SettingsRow icon={SPARKLES} title="tide's models" description="Sonnet writes; Haiku reads and sorts.">
          <Switch aria-label="tide's models" checked={key} disabled={!key} />
        </SettingsRow>
        {key ? null : (
          <SettingsRow
            icon={KEY}
            title="No Anthropic key on this server"
            description="Add ANTHROPIC_API_KEY to the server's .env.local."
          />
        )}
      </SettingsSection>
      <SettingsSection title="Budget" description="$6.56 of $8 today, $41 of $150 this month.">
        <UsageBar parts={today} limit={8_000_000} format={dollars} label="Spent today" className="py-3.5" />
      </SettingsSection>
      <SettingsSection title="Jobs" description="What the models do for you. Each one is capped by the budget above.">
        {JOBS.map((job) => (
          <SettingsRow
            key={job.label}
            title={
              <>
                {job.label}
                <span className="text-[13px] font-normal text-fg-muted">{job.words}</span>
              </>
            }
            description={job.line}
          >
            <Switch aria-label={job.label} checked={job.on && key} disabled={job.later || !key} />
          </SettingsRow>
        ))}
      </SettingsSection>
      <SettingsSection title="Spend by day" description="The last 30 days, by when each job stops. Days are in UTC.">
        <StackedColumns columns={DAYS} series={SERIES} label="Spend by day" format={dollars} className="py-4" />
      </SettingsSection>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <>
      <Section
        title="Card and rows"
        lead="Loading draws the rows' own shapes; an error says what didn't load with a retry; empty says what goes here and how to start."
      >
        <Preview
          stage="beige"
          height="xl"
          code={`<SettingsSection title="Devices" description="…" action={…}>\n  <SettingsRow icon={<BotIcon />} title="Claude on the laptop" description="…">…</SettingsRow>\n</SettingsSection>`}
        >
          <CardStates />
        </Preview>
        <Note>
          A small control (a switch, a menu) stays beside the words on a phone; pass `stack` for a wide one (a field,
          two buttons) and it drops under them.
        </Note>
      </Section>
      <Section
        title="Copy field"
        lead="A value to paste elsewhere: a token shown once, or a config kept as written. The icon turns to a check once copied."
      >
        <Preview
          stage="beige"
          height="lg"
          code={`<CopyField value={token} label="the token" />\n<CopyField value={config} label="the config" block />`}
        >
          <div className="flex w-full max-w-[520px] flex-col gap-3">
            <CopyField value="tide_dev_9f3k2m7q1x8v4b6n0z5c" label="the token" />
            <CopyField value={CONFIG} label="the config" block />
          </div>
        </Preview>
      </Section>
      <Section
        title="AI rows"
        lead="Settings, AI: the models' switch (and what's missing without a key), the budget, a switch per job with its state in words, and spend by day."
      >
        <Preview stage="beige" height="xl">
          <AiRows />
        </Preview>
        <Note>
          A job a later phase builds shows switched off and disabled, "Coming later". The day's columns stack by when
          each job stops; the legend names them, and each column says its total on hover and to screen readers.
        </Note>
      </Section>
      <Section
        title="Usage bar"
        lead="A limit and what fills it, each part in its colour with a legend. The share turns red past 90%."
      >
        <Preview stage="beige" height="md" code={`<UsageBar parts={parts} limit={limitBytes} />`}>
          <Usage />
        </Preview>
      </Section>
    </>
  )
}
