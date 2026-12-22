/**
 * Card example: cards that are real links, styled with cardVariants.
 * @stability unstable
 * @since 0.0.1
 */
import type { MouseEvent } from "react"

import { CardDescription, CardHeader, CardTitle, cardVariants } from "@envoyos/ui/card"
import { ChevronRightIcon, FolderIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const VARIANTS = ["elevated", "outline", "flat", "field"] as const

/**
 * Cards that are real links, styled with cardVariants.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Interactive() {
  return (
    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
      {VARIANTS.map((variant) => {
        // The demo stays on the page; an app lets the link navigate.
        const open = (event: MouseEvent<HTMLAnchorElement>) => {
          event.preventDefault()
          toast("Opened Northwind", { description: `${variant} card` })
        }

        return (
          <a
            key={variant}
            href="/workspaces/northwind"
            onClick={open}
            aria-label={`Northwind, ${variant} card`}
            className={cardVariants({ variant, interactive: true, className: "no-underline" })}
          >
            <CardHeader className="pb-5">
              <span className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
                  <CardTitle>Northwind</CardTitle>
                </span>
                <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
              </span>
              <CardDescription>{variant}, 1,947 members</CardDescription>
            </CardHeader>
          </a>
        )
      })}
    </div>
  )
}
