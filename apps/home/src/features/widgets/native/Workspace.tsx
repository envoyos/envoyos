/**
 * What the owner's installation reports: unread notifications, approvals, recent jobs and machine heartbeats.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useFormat } from "@envoyos/ui/format-provider"
import { InboxIcon, ServerIcon, ShieldCheckIcon, ZapIcon } from "@envoyos/ui/icons"
import { Option } from "effect"
import type { Atom } from "effect/reactivity"
import { AsyncResult } from "effect/reactivity"

import { homeAtom, sampleAtom, signedOut } from "../../../atoms/home.ts"
import { column, Figure, WidgetHead, WidgetRow } from "../components/WidgetParts.tsx"
import { type NativeProps, useClock } from "./types.ts"

type Summary = Extract<Atom.Type<typeof homeAtom>, { _tag: "Success" }>["value"]

interface Row {
  id: string
  name: string
  value?: string
  /** A machine that answered within the last two minutes. */
  live?: boolean
}

const kinds = {
  inbox: { title: "Unread", icon: InboxIcon, tone: "text-sky-500", empty: "All caught up" },
  approvals: { title: "Approvals", icon: ShieldCheckIcon, tone: "text-emerald-500", empty: "Nothing to approve" },
  runs: { title: "Recent jobs", icon: ZapIcon, tone: "text-orange-500", empty: "No recent jobs" },
  health: { title: "Servers", icon: ServerIcon, tone: "text-violet-500", empty: "No machines connected" }
}

// A machine reports every minute, so one missed heartbeat is not yet a machine that is down.
const patience = 120000

/** @internal */
export function Workspace({ active, sample, kind: name }: NativeProps) {
  const kind = name as keyof typeof kinds
  const { title, icon, tone, empty } = kinds[kind]
  const scope = useHomeScope()
  const status = useAtomValue(sample ? sampleAtom : scope === "local" ? signedOut : homeAtom)
  const summary = Option.getOrUndefined(AsyncResult.value(status))
  const now = useClock(active && !sample && kind === "health", 60000)
  const format = useFormat()

  function rowsOf(summary: Summary): ReadonlyArray<Row> {
    switch (kind) {
      case "inbox":
        return summary.inbox.filter((row) => row.status.toLowerCase() === "unread").map((row) => ({
          id: row.id,
          name: row.title
        }))
      case "health":
        return summary.machines.map((machine) => ({
          id: machine.name,
          name: machine.name,
          live: !machine.draining && !!machine.heartbeat && now.getTime() - machine.heartbeat < patience,
          value: machine.draining
            ? "Draining"
            : machine.heartbeat
            ? format.ago(machine.heartbeat, now)
            : "Never seen"
        }))
      default:
        return summary[kind].map((row) => ({ id: row.id, name: row.title }))
    }
  }

  if (!summary) {
    return (
      <div className={column}>
        <WidgetHead icon={icon} tone={tone} title={title} />
        <p className="text-xs opacity-75">
          {scope === "local" ? "Sign in to view" : status._tag === "Failure" ? "Can’t reach the server" : "Loading…"}
        </p>
      </div>
    )
  }

  const rows = rowsOf(summary)
  const health = kind === "health"
  const count = health ? rows.filter((row) => row.live).length : rows.length

  return (
    <div className={column}>
      <WidgetHead icon={icon} tone={tone} title={title}>
        {status._tag === "Failure" && <span className="font-normal opacity-75 narrow:hidden">Offline</span>}
      </WidgetHead>
      <div className="flex min-w-0 items-end gap-4 tall:flex-1 tall:flex-col tall:items-stretch tall:justify-between">
        <Figure
          value={count}
          unit={health && rows.length > 0 && <span className="wide:short:hidden">online</span>}
          detail={!rows.length && empty}
        />
        {rows.length > 0 && (
          <span className="grid min-w-0 flex-1 grid-cols-1 narrow:hidden tall:flex-none tall:divide-y tall:divide-current/10 short:[&>:nth-child(n+4)]:hidden">
            {rows.slice(0, 4).map((row) => (
              <WidgetRow
                key={row.id}
                name={row.name}
                value={row.value}
                mark={health && (
                  <span className={"size-2 shrink-0 rounded-full " + (row.live ? "bg-emerald-500" : "bg-orange-500")} />
                )}
              />
            ))}
          </span>
        )}
      </div>
    </div>
  )
}
