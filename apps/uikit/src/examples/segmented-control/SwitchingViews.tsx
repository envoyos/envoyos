/**
 * Segmented control example: switch between views, sliding toward the chosen one.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { ActivityIcon, LayoutDashboardIcon, UsersIcon } from "@envoyos/ui/icons"
import { MorphHeight, MorphSwap } from "@envoyos/ui/morph"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"

const VIEWS = [
  {
    value: "overview",
    label: "Overview",
    icon: <LayoutDashboardIcon aria-hidden="true" />,
    rows: [
      { label: "3 active projects" },
      { label: "12 open tasks" },
      { label: "2 invoices due this week" }
    ]
  },
  {
    value: "activity",
    label: "Activity",
    icon: <ActivityIcon aria-hidden="true" />,
    rows: [
      { label: "Tomás Reyes merged a pull request", person: "Tomás Reyes" },
      { label: "Mira Okafor commented on Design system", person: "Mira Okafor" }
    ]
  },
  {
    value: "members",
    label: "Members",
    icon: <UsersIcon aria-hidden="true" />,
    rows: [
      { label: "Ana Silva", person: "Ana Silva" },
      { label: "Tomás Reyes", person: "Tomás Reyes" },
      { label: "Mira Okafor", person: "Mira Okafor" },
      { label: "Jonah Pierce", person: "Jonah Pierce" }
    ]
  }
] as const

/**
 * Switch between views, sliding toward the chosen one.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SwitchingViews() {
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(1)

  const view = VIEWS[index] ?? VIEWS[0]

  const change = (value: string | null) => {
    const next = VIEWS.findIndex((item) => item.value === value)
    if (next === -1) return

    setDirection(next >= index ? 1 : -1)
    setIndex(next)
  }

  return (
    <div className="flex w-full max-w-96 flex-col gap-4">
      <SegmentedControl block value={view.value} onValueChange={change} aria-label="View">
        {VIEWS.map((item) => (
          <SegmentedControlItem key={item.value} value={item.value}>
            {item.icon}
            {item.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <MorphHeight className="rounded-lg bg-bg shadow-hairline">
        <MorphSwap id={view.value} direction={direction}>
          <ul className="[&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            {view.rows.map((row) => (
              <li key={row.label} className="flex h-12 items-center gap-3 px-4 text-[15px] font-medium">
                {"person" in row ? <Avatar name={row.person} size="sm" /> : null}
                {row.label}
              </li>
            ))}
          </ul>
        </MorphSwap>
      </MorphHeight>
    </div>
  )
}
