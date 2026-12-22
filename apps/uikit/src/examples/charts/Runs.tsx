/**
 * Charts example: runs by status as one bar, with a legend that filters.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { StatusDistribution } from "@envoyos/ui/status-distribution"

const RUNS = [
  { name: "Completed", count: 17, kind: "completed" },
  { name: "Running", count: 2, kind: "running" },
  { name: "Failed", count: 1, kind: "failed" }
] as const

/**
 * Runs by status as one bar, with a legend that filters.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Runs() {
  const [selected, setSelected] = useState<ReadonlyArray<string>>([])

  const toggle = (name: string) => {
    setSelected(selected.includes(name) ? selected.filter((value) => value !== name) : [...selected, name])
  }

  return (
    <div className="w-full">
      <StatusDistribution label="Runs by status" items={RUNS} selected={selected} toggle={toggle} />
    </div>
  )
}
