/**
 * One option panel under "More options" on the sign-in screen.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/ui/collapsible"
import { ChevronLeftIcon, ChevronRight } from "@envoyos/ui/icons"
import { type ReactNode, useEffect, useRef, useState } from "react"

import type { AccessPage } from "../model/accountMode.ts"

/**
 * A collapsible option. Its panel mounts when it first opens, so the page starts with one form for a password manager
 * to fill, and then stays mounted, so a draft survives switching panels. Open, it shows `heading` as the panel's title
 * with a Back button, and focus moves to the heading.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessOption({ children, heading, icon, name, page, onPageChange, subtitle, title: label }: {
  readonly children: ReactNode
  readonly heading: string
  readonly icon: ReactNode
  readonly name: AccessPage
  readonly page: AccessPage | undefined
  readonly onPageChange: (page: AccessPage | undefined) => void
  readonly subtitle: string
  readonly title: string
}) {
  const open = page === name
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)

  const headingElement = useRef<HTMLHeadingElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const returning = useRef(false)

  useEffect(() => {
    if (open) headingElement.current?.focus()
    else if (returning.current) trigger.current?.focus()

    returning.current = false
  }, [open])

  return (
    <Collapsible
      className="access-option"
      id={name + "-options"}
      open={open}
      onOpenChange={(next) => onPageChange(next ? name : undefined)}
    >
      {open ?
        (
          <div className="access-heading">
            <Button
              variant="ghost"
              className="access-back"
              aria-label="Back to sign-in options"
              onClick={() => {
                returning.current = true
                onPageChange(undefined)
              }}
            >
              <ChevronLeftIcon />Back
            </Button>
            {icon}
            <h2 ref={headingElement} tabIndex={-1}>{heading}</h2>
          </div>
        ) :
        (
          <CollapsibleTrigger ref={trigger} chevron={false} className="access-trigger text-left">
            {icon}
            <span>
              {label}
              <small>{subtitle}</small>
            </span>
            <ChevronRight size={16} />
          </CollapsibleTrigger>
        )}
      <CollapsiblePanel keepMounted panelClassName="grid min-w-0 gap-2.5">
        {opened && children}
      </CollapsiblePanel>
    </Collapsible>
  )
}
