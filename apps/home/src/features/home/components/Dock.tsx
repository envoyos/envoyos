/**
 * Desktop shortcuts and dock magnification.
 * @stability unstable
 * @since 0.0.1
 */
import { Toolbar } from "@envoyos/glass-ui"
import { Fragment } from "react"

import { DesktopIcon } from "./DesktopIcon.tsx"
import { CalendarIcon } from "./Widgets.tsx"

interface Shortcut {
  id: string
  name: string
  src?: string | undefined
  href?: string
  action?: () => void
}

/** @internal */
export function Dock({ windows, items, style, magnify, active }: {
  windows: boolean
  items: Array<Shortcut>
  style: "light" | "dark" | "color"
  magnify: boolean
  active: ReadonlyArray<string>
}) {
  return (
    <nav className="desk-dock" aria-label="Dock" data-magnify={magnify}>
      <Toolbar.Root aria-label="Shortcuts">
        {items.map(({ id, name, href, action, src }, i) => {
          const props = {
            className: "dock-slot",
            "aria-label": name,
            "data-panel": name,
            "data-active": !href && active.includes(id),
            title: name
          }

          const content = (
            <span className="dock-art">
              {id === "calendar" && !href
                ? <CalendarIcon />
                : <DesktopIcon id={id} name={name} src={src} style={style} />}
            </span>
          )

          return (
            <Fragment key={(href ? "app:" : "panel:") + id}>
              {i === items.length - 2 && <Toolbar.Separator />}
              {href
                ? (
                  <a
                    {...props}
                    href={href}
                    onClick={(event) => {
                      if (!windows || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

                      event.preventDefault()
                      window.open(href, "_blank", "popup,noopener,noreferrer,width=1180,height=820")
                    }}
                  >
                    {content}
                  </a>
                )
                : <Toolbar.Button icon {...props} onClick={action}>{content}</Toolbar.Button>}
            </Fragment>
          )
        })}
      </Toolbar.Root>
    </nav>
  )
}
