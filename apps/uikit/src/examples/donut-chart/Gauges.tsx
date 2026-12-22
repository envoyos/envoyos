/**
 * Donut chart example: a storage gauge that springs as space is used and freed, beside two smaller gauges.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { RadialGauge } from "@envoyos/ui/donut-chart"
import { PlusIcon, Trash2Icon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const CAPACITY = 1000

const UPLOAD = 61

const formatGigabytes = (value: number) => value.toLocaleString()

const formatPercent = (value: number) => `${value}%`

/**
 * A storage gauge that springs as space is used and freed, beside two smaller gauges.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Gauges() {
  const [used, setUsed] = useState(724)

  const upload = () => {
    const next = Math.min(used + UPLOAD, CAPACITY)
    setUsed(next)

    if (next >= 900) toast.warning("Storage almost full", { description: "Free up space or upgrade your plan" })
  }

  const cleanUp = () => {
    setUsed(0)
    toast.success(`Freed ${used.toLocaleString()} GB`, { description: "Old backups and trash were removed" })
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-8">
      <div className="flex flex-col items-center gap-4">
        <RadialGauge
          value={used}
          max={CAPACITY}
          label="Storage used"
          caption="of 1,000 GB"
          format={formatGigabytes}
        />
        <div className="flex gap-2">
          <Button variant="secondary" onClick={cleanUp} disabled={used === 0}>
            <Trash2Icon aria-hidden="true" />
            Clean up
          </Button>
          <Button onClick={upload} disabled={used >= CAPACITY}>
            <PlusIcon aria-hidden="true" />
            Upload {UPLOAD} GB
          </Button>
        </div>
      </div>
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
  )
}
