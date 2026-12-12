// Which world the tab shows, and starting it again or leaving it.
import { cn } from "@envoyos/tide-ui/lib/cn"
import { useCallback } from "react"
import { switchPreview } from "../../activation.ts"
import { type Scenario, type ScenarioId, SCENARIOS } from "../../world/cast.ts"
import { Act, Group, usePreview } from "../controls.tsx"

const reload = () => window.location.reload()

function ScenarioCard({ scenario, current }: Readonly<{ scenario: Scenario; current: boolean }>) {
  const choose = useCallback(() => switchPreview(scenario.id), [scenario.id])
  return (
    <button
      type="button"
      aria-pressed={current}
      onClick={choose}
      className={cn(
        "grid gap-0.5 rounded-md px-3 py-2.5 text-left transition-colors focus-ring",
        current ? "bg-accent-50 shadow-[inset_0_0_0_1px_var(--color-accent-300)]" : "shadow-hairline",
        "cursor-pointer",
        !current && "hover:bg-hover"
      )}
    >
      <span className="text-[13px] font-semibold">{scenario.label}</span>
      <span className="text-[12.5px] leading-snug text-fg-muted">
        {scenario.description}
      </span>
    </button>
  )
}

export function ScenarioSection() {
  const store = usePreview()
  const changes = store.actions.length
  const reset = useCallback(() => store.reset(), [store])
  const leave = useCallback((scenario: ScenarioId | null) => switchPreview(scenario), [])

  return (
    <>
      <Group title="Scenario" hint="Each starts fresh. What you change is kept across reloads until you reset.">
        <div className="grid gap-1.5">
          {SCENARIOS.map((scenario) => (
            <ScenarioCard key={scenario.id} scenario={scenario} current={scenario.id === store.scenario} />
          ))}
        </div>
      </Group>
      <Group title="This tab" hint={`${changes} ${changes === 1 ? "change" : "changes"} on top of the scenario.`}>
        <div className="flex flex-wrap gap-2">
          <Act value={null} run={reset} disabled={changes === 0}>Reset changes</Act>
          <Act value={null} run={reload}>Reload</Act>
          <Act value={null} run={leave} tone="danger-soft">Leave preview</Act>
        </div>
      </Group>
    </>
  )
}
