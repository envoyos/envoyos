import { useCallback, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Trash2Icon, UploadIcon } from "@envoyos/ui/icons"
import { Meter } from "@envoyos/ui/meter"
import { toast } from "@envoyos/ui/toast"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Meter",
  group: "Feedback",
  order: 5,
  lead: "A reading inside a known range.",
  uses: ["@ui-sdk/react/meter"]
}

const PERCENT = { style: "percent", maximumFractionDigits: 0 } as const

function StorageUsage() {
  const [used, setUsed] = useState(18)
  const upload = useCallback(() => {
    const next = Math.min(used + 4, 40)
    setUsed(next)
    if (next / 40 >= 0.9) {
      toast.warning("Storage is almost full", { description: `${40 - next} GB left on your plan.` })
    }
  }, [used])
  const free = useCallback(() => {
    const freed = Math.min(used, 8)
    setUsed(used - freed)
    toast.success("Old backups deleted", { description: `${freed} GB freed.` })
  }, [used])
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-5">
      <Meter value={used} max={40} label="Storage used" format={GIGABYTES} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={upload} disabled={used >= 40}>
          <UploadIcon aria-hidden="true" />
          Upload 4 GB
        </Button>
        <Button variant="secondary" onClick={free} disabled={used === 0}>
          <Trash2Icon aria-hidden="true" />
          Delete old backups
        </Button>
      </div>
    </div>
  )
}

const GIGABYTES = (value: number) => `${value} of 40 GB`

const PROPS = [
  { name: "value", type: "number", description: "The reading." },
  { name: "min / max", type: "number", default: "0 / 100", description: "The range." },
  { name: "label", type: "ReactNode", description: "Visible name." },
  {
    name: "showValue",
    type: "boolean",
    default: "true",
    description: "Formatted value on the right."
  },
  {
    name: "warnAt / dangerAt",
    type: "number",
    default: "0.75 / 0.9",
    description: "Fractions of the range where the colour changes."
  },
  {
    name: "format",
    type: "Intl.NumberFormatOptions | (value) => string",
    description: "How the value reads."
  }
] as const

export default function MeterPage() {
  return (
    <>
      <Section title="Thresholds">
        <Preview height="lg" code={`<Meter value={81} label="API requests" warnAt={0.75} />`}>
          <div className="flex w-full max-w-[400px] flex-col gap-6">
            <Meter value={24} max={100} label="Tasks completed" />
            <Meter value={81} max={100} label="API requests" />
            <Meter value={0.96} max={1} format={PERCENT} label="Disk space" />
            <Meter value={0} max={40} label="Seats in use" />
          </div>
        </Preview>
      </Section>

      <Section title="Changing">
        <Preview code={`<Meter value={used} max={40} label="Storage used" />`}>
          <StorageUsage />
        </Preview>
      </Section>

      <Section title="Bare" lead="Name it with aria-label.">
        <Preview code={`<Meter value={62} showValue={false} aria-label="Memory usage" />`}>
          <div className="flex w-full max-w-[400px] flex-col gap-6">
            <Meter value={62} showValue={false} aria-label="Memory usage" />
            <Meter value={12} max={14} showValue={false} aria-label="Days of logs kept" />
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
