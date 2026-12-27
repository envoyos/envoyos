/**
 * A widget an installed app describes: its name at the top and what it reports at the bottom.
 * @stability unstable
 * @since 0.0.1
 */
import { ArrowUpRight } from "@envoyos/ui/icons"
import { Sparkline } from "@envoyos/ui/sparkline"

import { column, Figure, WidgetRow, words } from "../../widgets/components/WidgetParts.tsx"
import type { Contribution, Widget } from "../model/widgets.ts"
import { LinkList } from "./LinkList.tsx"

/** @internal */
export function AppCard({ item }: { item: Extract<Widget, { source: "app" }> }) {
  const { name, widget, origin } = item
  if (widget.kind === "live") return null

  const heading = (
    <span className="flex min-h-5 w-full items-center gap-2 text-xs font-medium">
      <span className="min-w-0 truncate opacity-85" title={name}>{name}</span>
      <ArrowUpRight
        size={14}
        className="ms-auto shrink-0 opacity-60 transition-transform motion-safe:group-hover/card:translate-x-0.5 motion-safe:group-hover/card:-translate-y-0.5"
      />
    </span>
  )
  const href = new URL(widget.path, origin).href

  if (widget.kind === "shortcuts") {
    return (
      <div className={"group/card " + column}>
        <a href={href} className="w-full" draggable={false}>{heading}</a>
        <LinkList links={widget.links.map((link) => ({ name: link.name, href: new URL(link.path, origin).href }))} />
      </div>
    )
  }

  return (
    <a className={"group/card " + column} href={href} draggable={false}>
      {heading}
      <Content widget={widget} />
    </a>
  )
}

function Content({ widget }: { widget: Exclude<Contribution, { kind: "shortcuts" | "live" }> }) {
  switch (widget.kind) {
    case "metric":
    case "trend":
      return (
        <span className="grid min-w-0 grid-cols-1 gap-2">
          <Figure
            className={words + " truncate"}
            value={<span title={widget.value}>{widget.value}</span>}
            detail={widget.caption}
          />
          {widget.kind === "trend" && <Sparkline values={widget.points} className="narrow:hidden" />}
        </span>
      )
    case "list":
      return (
        <span className="grid grid-cols-1 tall:divide-y tall:divide-current/10 short:[&>:nth-child(n+4)]:hidden">
          {widget.rows.map(({ label, value }, index) => <WidgetRow key={index} name={label} value={value} />)}
        </span>
      )
    default:
      return (
        <span className="line-clamp-4 text-xs break-words opacity-85 tall:line-clamp-[9] tall:flex-1 tall:text-[15px] tall:leading-6">
          {widget.text}
        </span>
      )
  }
}
