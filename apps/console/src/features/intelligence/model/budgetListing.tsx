/**
 * How the budget list shows its rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { BudgetStatus } from "@envoyos/protocol/AIBudgets"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { LayoutGridIcon, OrbitIcon } from "@envoyos/ui/icons"
import { IllustrationBilling } from "@envoyos/ui/illustrations/lifecycle"
import type { StatusKind } from "@envoyos/ui/status"
import { useMemo } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import type { Column } from "../../../lib/collection.ts"
import type { Listing } from "../../../lib/listing.ts"
import { budgetScope } from "./spend.ts"

/**
 * One budget in the list, with what it covers and how it stands in words.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BudgetRow extends Readonly<Record<string, unknown>> {
  readonly id: string
  readonly name: string
  readonly detail: string
  readonly standing: Standing
  readonly policy: typeof BudgetStatus.Type
}

type Standing = "Active" | "Only warns" | "Nearly used up" | "Used up" | "Blocks everything"

const kinds: Record<Standing, StatusKind> = {
  Active: "success",
  "Only warns": "planned",
  "Nearly used up": "warning",
  "Used up": "failed",
  "Blocks everything": "paused"
}

/**
 * How often a budget starts over.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const periodNames = { day: "Daily", week: "Weekly", month: "Monthly" } satisfies Record<
  typeof BudgetStatus.Type["config"]["period"],
  string
>

function standing({ config, usage }: typeof BudgetStatus.Type): Standing {
  if (config.paused) return "Blocks everything"

  const full = usage.remaining <= 0 || config.tokens !== undefined && usage.tokens >= config.tokens ||
    config.requests !== undefined && usage.requests >= config.requests
  if (full) return "Used up"
  if (config.notifyOnly) return "Only warns"

  return usage.warning ? "Nearly used up" : "Active"
}

/**
 * A budget as a list row. `names` gives the display name of an app or agent.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function budgetRow(policy: typeof BudgetStatus.Type, names: (id: string) => string): BudgetRow {
  return { id: policy.id, policy, standing: standing(policy), ...budgetScope(policy.config, names) }
}

const spent = ({ usage }: typeof BudgetStatus.Type) => usage.settled + usage.held

/**
 * A budget's spend as a bar, with the amount and the limit above it. Spend held by requests that still run is lighter.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetMeter({ policy }: { policy: typeof BudgetStatus.Type }) {
  const format = useFormat()
  const { limit } = policy.config
  const total = spent(policy)
  const percent = limit > 0 ? Math.min(100, total / limit * 100) : total ? 100 : 0
  const held = total ? percent * policy.usage.held / total : 0
  const state = standing(policy)

  return (
    <span className="grid min-w-44 gap-1.5 py-1.5 tabular-nums">
      <span className="flex items-baseline justify-between gap-3 text-xs">
        <span>
          <span className="text-[13px] font-medium text-fg">{format.money(total)}</span>
          {" of " + format.money(limit)}
        </span>
        <span>{format.percent(Math.round(percent) / 100)}</span>
      </span>
      <span
        role="meter"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className="flex h-1.5 overflow-hidden rounded-full bg-field-2"
      >
        <span
          className={state === "Used up" ? "bg-danger" : state === "Nearly used up" ? "bg-warning" : "bg-accent"}
          style={{ width: percent - held + "%" }}
        />
        <span className="bg-accent/40" style={{ width: held + "%" }} />
      </span>
    </span>
  )
}

// A column with a number the owner reads as money.
const money = (id: string, label: string, value: (policy: typeof BudgetStatus.Type) => number | undefined) =>
  ({
    id,
    label,
    group: false,
    value: (row) => value(row.policy) ?? "",
    format: (amount, format) => typeof amount === "number" ? format.money(amount, { exact: true }) : amount,
    render: (_, caption) => <span className="tabular-nums">{caption}</span>
  }) satisfies Column<BudgetRow>

const quota = (id: "requests" | "tokens", label: string) =>
  ({
    id,
    label,
    group: false,
    value: (row) => row.policy.config[id] === undefined ? "" : row.policy.usage[id],
    format: (count, format, row) => format.number(Number(count)) + " of " + format.number(row.policy.config[id] ?? 0)
  }) satisfies Column<BudgetRow>

/**
 * The budget list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const budgetList: Listing<BudgetRow> = {
  columns: [
    { id: "period", label: "Repeats", value: (row) => periodNames[row.policy.config.period] },
    {
      id: "used",
      label: "Spent",
      group: false,
      value: (row) => spent(row.policy),
      format: (amount, format) => format.money(Number(amount)),
      render: (row) => <BudgetMeter policy={row.policy} />
    },
    {
      id: "resets",
      label: "Starts over",
      group: false,
      value: (row) => row.policy.usage.resetsAt,
      format: (at, format) => format.dateTime(Number(at)),
      render: (row) => <Resets at={row.policy.usage.resetsAt} />
    },
    {
      id: "status",
      label: "Status",
      value: (row) => row.standing,
      render: (row) => <StatusValue name={row.standing} kind={kinds[row.standing]} />
    },
    money("remaining", "Left", ({ usage }) => usage.remaining),
    money("limit", "Limit", ({ config }) => config.limit),
    money("held", "Held for running requests", ({ usage }) => usage.held),
    {
      id: "alert",
      label: "Warns at",
      value: (row) => row.policy.config.notifyAt ?? "",
      format: (percent, format) => format.percent(Number(percent) / 100)
    },
    quota("requests", "Requests"),
    quota("tokens", "Tokens"),
    money("perRequest", "Most per request", ({ config }) => config.perRequest)
  ],
  hidden: ["remaining", "limit", "held", "alert", "requests", "tokens", "perRequest"],
  title: (row) => [row.name, row.detail].filter(Boolean).join(", "),
  heading: "Covers",
  Label: ({ row }) => (
    <span className="flex min-w-0 items-center gap-2">
      {row.policy.config.app
        ? <AppMark app={row.policy.config.app} />
        : row.policy.config.agent
        ? <OrbitIcon size={16} className="shrink-0 text-icon" />
        : <LayoutGridIcon size={16} className="shrink-0 text-icon" />}
      <span className="grid min-w-0">
        <span className="truncate text-[13px] font-medium">{row.name}</span>
        {row.detail && <span className="truncate text-xs text-fg-muted">{row.detail}</span>}
      </span>
    </span>
  ),
  empty: { artwork: IllustrationBilling, title: "No budgets yet" }
}

function Resets({ at }: { at: number }) {
  const format = useFormat()
  // Budgets start over at midnight UTC, so the day is the UTC one.
  const utc = useMemo(() => makeFormat({ ...format.settings, timeZone: "UTC" }), [format.settings])

  return <span className="whitespace-nowrap" title={format.dateTime(at)}>{utc.date(at)}</span>
}
