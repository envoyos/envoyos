/**
 * One option panel under "More options" on the sign-in screen.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/ui/collapsible"
import { ChevronRight } from "@envoyos/ui/icons"
import type { ReactNode } from "react"

import type { AccessPage } from "../model/accountMode.ts"

/**
 * A collapsible option. Its panel stays mounted while closed, so a draft survives switching panels.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessOption({ children, icon, name, page, onPageChange, subtitle, title }: {
  readonly children: ReactNode
  readonly icon: ReactNode
  readonly name: AccessPage
  readonly page: AccessPage | undefined
  readonly onPageChange: (page: AccessPage | undefined) => void
  readonly subtitle: string
  readonly title: string
}) {
  return (
    <Collapsible
      className="access-option"
      id={name + "-options"}
      open={page === name}
      onOpenChange={(open) => onPageChange(open ? name : undefined)}
    >
      <CollapsibleTrigger chevron={false} className="access-trigger text-left">
        {icon}
        <span>
          {title}
          <small>{subtitle}</small>
        </span>
        <ChevronRight size={15} />
      </CollapsibleTrigger>
      <CollapsiblePanel keepMounted panelClassName="grid min-w-0 gap-2.5">
        {children}
      </CollapsiblePanel>
    </Collapsible>
  )
}
