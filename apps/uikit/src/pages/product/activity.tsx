import { Empty } from "@envoyos/ui/empty"
import { Skeleton, SkeletonProvider } from "@envoyos/ui/skeleton"
import { MousePointerIcon } from "lucide-react"
import { ActivityRow } from "../../examples/tide/activity/activity-row.tsx"
import { SessionSummary } from "../../examples/tide/activity/session-summary.tsx"
import { LoadProblem } from "../../examples/tide/load-problem.tsx"

import { Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF } from "../../docs/samples/accounts.ts"
import { ACTIVITY, SESSION } from "../../docs/samples/tide.ts"
import { DemoBar, retry, useDemoState } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

const ICON = <MousePointerIcon />

export const meta: PageMeta = {
  title: "Activity",
  group: "Activity",
  order: 1,
  lead: "What you did on X, as the extension saw it: a timeline of rows and a summary per session.",
  uses: ["skullet", "torph", "date-fns"]
}

function Timeline() {
  const [state, control] = useDemoState()
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <DemoBar>{control}</DemoBar>
      {state === "error" ?
        <LoadProblem onRetry={retry}>Unable to load activity.</LoadProblem> :
        state === "empty" ?
        (
          <Empty
            icon={ICON}
            title="Nothing yet today"
            description="What you do on X shows up here as you browse."
          />
        ) :
        (
          <Skeleton data={state === "loading" ? null : ACTIVITY} sample={ACTIVITY} label="Loading activity">
            {(items) => (
              <ul className="rounded-[10px] bg-bg px-4 shadow-card dark:bg-bg-2 [&>li+li]:border-t [&>li+li]:border-hairline dark:[&>li+li]:border-border">
                {items.map((item, index) => (
                  <ActivityRow
                    // Example rows have no ids; their order is fixed.
                    // oxlint-disable-next-line react/no-array-index-key
                    key={index}
                    item={item}
                    {...(index % 3 === 0 ? { account: PERSONAL_REF } : {})}
                  />
                ))}
              </ul>
            )}
          </Skeleton>
        )}
    </div>
  )
}

function Session() {
  const [state, control] = useDemoState(["ready", "loading"])
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <DemoBar>{control}</DemoBar>
      <Skeleton data={state === "loading" ? null : SESSION} sample={SESSION} label="Loading session">
        {(session) => <SessionSummary session={session} />}
      </Skeleton>
    </div>
  )
}

export default function ActivityPage() {
  return (
    <SkeletonProvider>
      <Section
        title="Activity row"
        lead="One row per thing done, in a list. With an account, its avatar marks which account did it: use that when showing all accounts."
      >
        <Preview stage="beige" height="xl">
          <Timeline />
        </Preview>
      </Section>

      <Section title="Session summary" lead="A browsing session at a glance, above its rows.">
        <Preview stage="beige" height="lg">
          <Session />
        </Preview>
      </Section>
    </SkeletonProvider>
  )
}
