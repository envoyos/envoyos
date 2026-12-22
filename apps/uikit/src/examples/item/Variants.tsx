/**
 * Item example: the four item surfaces, each a row that opens a project.
 * @stability unstable
 * @since 0.0.1
 */
import type { MouseEvent } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Item, ItemLink } from "@envoyos/ui/item"
import { toast } from "@envoyos/ui/toast"

const VARIANTS = ["plain", "outline", "card", "muted"] as const

// The demo stays on the page; an app lets the link navigate.
const open = (event: MouseEvent<HTMLAnchorElement>) => {
  event.preventDefault()
  toast("Opened Website")
}

/**
 * The four item surfaces, each a row that opens a project.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Variants() {
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-4">
      {VARIANTS.map((variant) => (
        <figure key={variant} className="m-0 flex flex-col items-center gap-3">
          <Item
            variant={variant}
            interactive
            media={<Avatar name="Website" shape="square" color="#7c3aed" />}
            title={
              <ItemLink href="/projects/website" onClick={open}>
                Website
              </ItemLink>
            }
            description="Marketing site and docs"
            actions={
              <Badge tone="live" dot="pulse">
                Active
              </Badge>
            }
          />
          <figcaption className="font-mono text-[11px] text-fg-subtle">{variant}</figcaption>
        </figure>
      ))}
    </div>
  )
}
