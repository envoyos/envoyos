import { Empty } from "@envoyos/tide-ui/empty"
import type { ReactNode } from "react"

/** What a data card shows with nothing to show yet: an icon, one line, and the reason or next step. */
export function CardEmpty({
  icon,
  title,
  description
}: {
  readonly icon: ReactNode
  readonly title: string
  readonly description?: string
}) {
  return (
    <Empty
      icon={icon}
      title={title}
      description={description}
      className="gap-2 py-6 [&_h3]:font-sans [&_h3]:text-[15px] [&_h3]:font-semibold [&_p]:text-[13px] [&_p]:leading-[18px]"
    />
  )
}
