import { useCallback, useMemo, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { DonutChart, type DonutSegment, RadialGauge } from "@envoyos/tide-ui/donut-chart"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { toast } from "@envoyos/tide-ui/toast"
import { GlobeIcon, LinkIcon, MailIcon, PlusIcon, SearchIcon, Share2Icon, Trash2Icon } from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Donut and gauge",
  group: "Data",
  order: 2,
  lead: "Parts of a whole, and progress toward a cap.",
  uses: ["@tanstack/charts", "motion", "torph"]
}

const SEGMENTS: ReadonlyArray<DonutSegment> = [
  {
    key: "search",
    label: "Search",
    value: 18_400,
    color: "accent",
    icon: <SearchIcon aria-hidden="true" className="size-5 text-fg-muted" />
  },
  {
    key: "direct",
    label: "Direct",
    value: 12_900,
    color: "sky",
    icon: <GlobeIcon aria-hidden="true" className="size-5 text-fg-muted" />
  },
  {
    key: "social",
    label: "Social",
    value: 7_300,
    color: "leaf",
    icon: <Share2Icon aria-hidden="true" className="size-5 text-fg-muted" />
  },
  {
    key: "referral",
    label: "Referral",
    value: 4_100,
    color: "sun",
    icon: <LinkIcon aria-hidden="true" className="size-5 text-fg-muted" />
  },
  {
    key: "email",
    label: "Email",
    value: 2_200,
    color: "ember",
    icon: <MailIcon aria-hidden="true" className="size-5 text-fg-muted" />
  }
]

// Each source's share drifts a little with the range, so switching it moves the ring.
const RANGES = {
  "7d": { label: "7 days", scale: [0.22, 0.27, 0.3, 0.2, 0.31] },
  "30d": { label: "30 days", scale: [1, 1, 1, 1, 1] },
  "90d": { label: "90 days", scale: [3.1, 2.7, 3.6, 2.4, 3.3] }
} as const

type Range = keyof typeof RANGES

const RANGE_KEYS = Object.keys(RANGES) as Array<Range>

const isRange = (value: string | null): value is Range => value !== null && value in RANGES

function TrafficSources() {
  const [range, setRange] = useState<Range>("30d")
  const change = useCallback((next: string | null) => {
    if (isRange(next)) {
      setRange(next)
    }
  }, [])
  const segments = useMemo(
    () =>
      SEGMENTS.map((segment, index) => ({
        ...segment,
        value: Math.round(segment.value * (RANGES[range].scale[index] ?? 1))
      })),
    [range]
  )
  return (
    <div className="flex w-full max-w-[560px] flex-col items-center gap-6">
      <SegmentedControl value={range} onValueChange={change} aria-label="Range">
        {RANGE_KEYS.map((key) => (
          <SegmentedControlItem key={key} value={key}>
            {RANGES[key].label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <DonutChart
        segments={segments}
        label={`Visits in the last ${RANGES[range].label} by source`}
        centerLabel="Visits"
        format={formatVisits}
        className="w-full"
      />
    </div>
  )
}

const STORAGE: ReadonlyArray<DonutSegment> = [
  { key: "documents", label: "Documents", value: 2412, color: "accent" },
  { key: "images", label: "Images", value: 1530, color: "sky" },
  { key: "video", label: "Video", value: 988, color: "leaf" },
  { key: "other", label: "Other", value: 402, color: "sun" }
]

const formatVisits = (value: number) => value.toLocaleString()
const formatPercent = (value: number) => `${value}%`

function UsageGauge() {
  const [used, setUsed] = useState(724)
  const gain = useCallback(() => {
    setUsed((value) => Math.min(value + 61, 1000))
    if (used + 61 >= 900) {
      toast.warning("Storage almost full", { description: "Free up space or upgrade your plan" })
    }
  }, [used])
  const clear = useCallback(() => {
    setUsed(0)
    toast.success(`Freed ${used.toLocaleString()} GB`, { description: "Old backups and trash were removed" })
  }, [used])
  return (
    <div className="flex flex-col items-center gap-4">
      <RadialGauge
        value={used}
        max={1000}
        label="Storage used"
        caption="of 1,000 GB"
        format={formatVisits}
      />
      <div className="flex gap-2">
        <Button variant="secondary" onClick={clear} disabled={used === 0}>
          <Trash2Icon aria-hidden="true" />
          Clean up
        </Button>
        <Button onClick={gain} disabled={used >= 1000}>
          <PlusIcon aria-hidden="true" />
          Upload 61 GB
        </Button>
      </div>
    </div>
  )
}

const DONUT_PROPS = [
  {
    name: "segments",
    type: "readonly DonutSegment[]",
    description: "key, label, value, optional colour and icon."
  },
  { name: "label", type: "string", description: "Read to screen readers in place of the drawing." },
  {
    name: "centerLabel",
    type: "string",
    default: "\"Total\"",
    description: "Under the total; replaced by the hovered segment's label."
  },
  { name: "size", type: "number", default: "200", description: "Ring diameter." },
  {
    name: "thickness",
    type: "number",
    default: "22",
    description: "Ring width; the hovered segment grows by 4."
  },
  {
    name: "legend",
    type: "boolean",
    default: "true",
    description: "Rows beside the ring that highlight with it."
  }
] as const

const GAUGE_PROPS = [
  { name: "value", type: "number", description: "Current value; the ring springs to it." },
  { name: "max", type: "number", default: "100", description: "The cap." },
  { name: "label", type: "string", description: "Names the meter for screen readers." },
  { name: "caption", type: "string", description: "Under the figure." },
  { name: "color", type: "ChartColor", default: "\"accent\"", description: "Ring colour." }
] as const

export default function DonutChartPage() {
  return (
    <>
      <Section title="Traffic by source">
        <Preview
          height="xl"
          code={`<DonutChart segments={sourcesFor(range)} label="Traffic by source" centerLabel="Visits" />`}
        >
          <TrafficSources />
        </Preview>
      </Section>

      <Section title="Without a legend">
        <Preview
          code={`<DonutChart segments={storage} legend={false} size={160} thickness={18} />`}
        >
          <DonutChart
            segments={STORAGE}
            legend={false}
            size={160}
            thickness={18}
            label="Storage used by file type"
            centerLabel="MB"
          />
        </Preview>
      </Section>

      <Section title="Gauge">
        <Preview
          height="lg"
          code={`<RadialGauge value={724} max={1000} label="Storage used" caption="of 1,000 GB" />`}
        >
          <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-8">
            <UsageGauge />
            <RadialGauge
              value={38}
              max={100}
              color="leaf"
              label="Sprint progress"
              caption="complete"
              format={formatPercent}
              size={140}
              thickness={12}
            />
            <RadialGauge
              value={92}
              max={100}
              color="ember"
              label="API quota used"
              caption="of quota"
              format={formatPercent}
              size={140}
              thickness={12}
            />
          </div>
        </Preview>
      </Section>

      <Section title="DonutChart props">
        <PropsTable rows={DONUT_PROPS} />
      </Section>
      <Section title="RadialGauge props">
        <PropsTable rows={GAUGE_PROPS} />
      </Section>
    </>
  )
}
