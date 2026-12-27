/**
 * The desktop's own widgets, the calendar and the summary. Cards of apps and of the owner go to their own renderers.
 * @stability unstable
 * @since 0.0.1
 */
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { CircleCheckIcon, InboxIcon, ZapIcon } from "@envoyos/ui/icons"

import { column, figure } from "../../widgets/components/WidgetParts.tsx"
import { useDayFormat } from "../hooks/useDayFormat.ts"
import type { Counter, Widget } from "../model/widgets.ts"
import { AppCard } from "./AppCard.tsx"
import { PersonalCard } from "./PersonalCard.tsx"

const dayMs = 86400000
// The sixth of January 2024 was a Saturday, so the seven days after it name a week from Sunday.
const sunday = Date.UTC(2024, 0, 7)

function DateCard() {
  const now = useNow(30000)
  const format = useFormat()
  const days = useDayFormat()
  const [year, month, day] = format.dayKey(now).split("-").map(Number)
  const today = Date.UTC(year, month - 1, day)
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const week = Array.from({ length: 7 }, (_, i) => today + (i - new Date(today).getUTCDay()) * dayMs)
  const cell =
    "grid size-6 place-items-center rounded-full aria-[current=date]:bg-accent-solid aria-[current=date]:font-medium aria-[current=date]:text-white"

  return (
    <>
      <span className="flex w-full items-center gap-2.5 narrow:h-full narrow:flex-col narrow:items-start narrow:justify-between">
        <span className="order-2 min-w-0 text-xs leading-4 narrow:order-none">
          <span className="block truncate font-semibold text-red-600 dark:text-red-400">
            {format.weekday(now, "long")}
          </span>
          <span className="block truncate opacity-75">
            <span className="narrow:hidden">{format.month(now, { year: true })}</span>
            <span className="wide:hidden">{format.month(now)}</span>
          </span>
        </span>
        <span className={figure + " wide:text-[40px]"}>{day}</span>
      </span>
      <span
        className="grid w-full grid-cols-7 place-items-center gap-y-0.5 text-xs tabular-nums narrow:hidden tall:hidden"
        aria-hidden="true"
      >
        {week.map((at) => (
          <span key={at} className="grid justify-items-center gap-0.5">
            <span className="text-[10px] opacity-60">{days.weekday(at, "narrow")}</span>
            <span aria-current={at === today ? "date" : undefined} className={cell}>{new Date(at).getUTCDate()}</span>
          </span>
        ))}
      </span>
      <span
        className="hidden w-full flex-1 grid-cols-7 place-items-center border-t border-current/10 pt-2 text-xs tabular-nums tall:wide:grid"
        aria-hidden="true"
      >
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index} className="text-[10px] font-medium opacity-60">
            {days.weekday(sunday + index * dayMs, "narrow")}
          </span>
        ))}
        {Array.from({ length: count }, (_, index) => (
          <span
            key={index}
            style={index === 0 ? { gridColumnStart: first + 1 } : undefined}
            aria-current={day === index + 1 ? "date" : undefined}
            className={cell}
          >
            {index + 1}
          </span>
        ))}
      </span>
    </>
  )
}

// Where each count leads: unread messages open the bell, the rest open the page that lists them.
const counts = {
  inbox: { icon: InboxIcon, tone: "text-sky-500", place: "notifications" },
  approvals: { icon: CircleCheckIcon, tone: "text-emerald-500", place: "approvals" },
  runs: { icon: ZapIcon, tone: "text-orange-500", place: "activity" }
}

function Summary({ items, show }: { items: ReadonlyArray<Counter>; show: (id: string) => void }) {
  return (
    <div className="flex h-full flex-col tall:divide-y tall:divide-current/10">
      {items.map(({ id, name, value }) => {
        const { icon: Icon, tone, place } = counts[id]

        return (
          <Button
            key={id}
            variant="unstyled"
            size="custom"
            className="flex min-h-0 flex-1 items-center gap-2.5 text-left text-[13px] font-normal transition-opacity hover:opacity-70 tall:gap-3 tall:text-[15px]"
            onClick={() => show(place)}
          >
            <Icon className={"size-4 shrink-0 tall:size-5 " + tone} />
            <span className="min-w-0 truncate narrow:sr-only">{name}</span>
            {value
              ? (
                <span className="ms-auto text-[17px] font-medium tracking-tight tabular-nums tall:text-[28px]">
                  {value}
                </span>
              )
              : <span aria-hidden="true" className="ms-auto h-3.5 w-5 animate-pulse rounded bg-current/10" />}
          </Button>
        )
      })}
    </div>
  )
}

/** @internal */
export function BuiltInCard({ item, show, edit }: { item: Widget; show: (id: string) => void; edit: () => void }) {
  if (item.source === "app") return <AppCard item={item} />
  if (item.source === "personal") return <PersonalCard widget={item.widget} edit={edit} />
  if (item.counters) return <Summary items={item.counters} show={show} />

  return (
    <Button
      variant="unstyled"
      size="custom"
      className={column + " font-normal whitespace-normal"}
      onClick={() => show(item.id)}
    >
      <span className="sr-only">{"Open " + item.name + ","}</span>
      <DateCard />
    </Button>
  )
}
