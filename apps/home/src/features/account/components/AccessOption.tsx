/**
 * The account ceremony reads all four panels, even when only one is visible.
 * @stability unstable
 * @since 0.0.1
 */
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/ui/collapsible"
import { ChevronRight } from "@envoyos/ui/icons"
import { type ReactNode, useState } from "react"

const options = ["recover", "invite", "passkeys", "pairing"] as const

/** @internal */
export type AccessPage = typeof options[number]

/** @internal */
export function useAccessOptions(scenario?: string) {
  const [page, setPage] = useState(() => {
    const parameters = new URLSearchParams(location.search)
    return options.find((option) => scenario ? option === scenario : parameters.has(option))
  })

  return { page, setPage }
}

/** @internal */
export function AccessOption({ children, icon, name, options, subtitle, title }: {
  children: ReactNode
  icon: ReactNode
  name: AccessPage
  options: ReturnType<typeof useAccessOptions>
  subtitle: string
  title: string
}) {
  return (
    <Collapsible
      className="access-option"
      id={name + "-options"}
      open={options.page === name}
      onOpenChange={(open) => options.setPage(open ? name : undefined)}
    >
      <CollapsibleTrigger chevron={false} className="access-trigger text-left">
        {icon}
        <span>
          {title}
          <small>{subtitle}</small>
        </span>
        <ChevronRight size={15} />
      </CollapsibleTrigger>
      <CollapsiblePanel keepMounted className="grid min-w-0 gap-2.5">
        {children}
      </CollapsiblePanel>
    </Collapsible>
  )
}
