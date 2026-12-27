/**
 * A trigger that shows and hides an animated panel.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Collapsible as CollapsibleRoot,
  CollapsiblePanel as CollapsiblePanelPrimitive,
  CollapsibleTrigger as CollapsibleTriggerPrimitive
} from "@ui-sdk/react/collapsible"
import type { ComponentProps, ReactNode } from "react"

import { ChevronDownIcon, ChevronRightIcon } from "./icons.tsx"
import { type ClassNameProp, cn, type WithNode } from "./lib/cn.ts"

/**
 * Root that holds the open state of one trigger and its panel. It lays out its children in a column.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Collapsible({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CollapsibleRoot>>) {
  return <CollapsibleRoot {...props} className={cn("flex flex-col", className)} />
}

/**
 * Props for `CollapsibleTrigger`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type CollapsibleTriggerProps =
  & WithNode<
    ComponentProps<typeof CollapsibleTriggerPrimitive>
  >
  & {
    /** A trailing chevron that flips as the panel opens. */
    readonly chevron?: boolean
  }

/**
 * The button that toggles the panel. It shows a chevron that flips when open unless `chevron` is `false`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CollapsibleTrigger({
  className,
  chevron = true,
  children,
  ...props
}: CollapsibleTriggerProps) {
  return (
    <CollapsibleTriggerPrimitive
      {...props}
      className={cn(
        "group/collapsible -mx-1 inline-flex items-center gap-1.5 rounded-xs px-1 text-[15px] font-medium text-fg-muted transition-colors duration-150 hover:text-fg focus-ring data-open:text-fg data-disabled:pointer-events-none data-disabled:opacity-45",
        className
      )}
    >
      {children}
      {chevron ?
        (
          <ChevronDownIcon
            aria-hidden="true"
            className="size-4 text-icon transition-[rotate,color] duration-[350ms] ease-swift group-hover/collapsible:text-fg group-data-open/collapsible:-rotate-180 group-data-open/collapsible:text-fg motion-reduce:transition-none"
            strokeWidth={2.2}
          />
        ) :
        null}
    </CollapsibleTriggerPrimitive>
  )
}

/**
 * `className` styles the animated panel; `panelClassName` styles the box inside it that holds the content.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CollapsiblePanel({
  className,
  panelClassName,
  children,
  ...props
}: WithNode<ComponentProps<typeof CollapsiblePanelPrimitive>> & { readonly panelClassName?: string }) {
  return (
    <CollapsiblePanelPrimitive
      {...props}
      className={cn(
        "h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity,filter] duration-300 ease-snappy starting:h-0 starting:opacity-0 starting:blur-[2px] ending:h-0 ending:opacity-0 ending:duration-200 motion-reduce:transition-none",
        className
      )}
    >
      <div className={panelClassName}>{children}</div>
    </CollapsiblePanelPrimitive>
  )
}

/**
 * Props for `Disclosure`. `label` is the button's text, such as "More options".
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type DisclosureProps = Omit<ClassNameProp<ComponentProps<typeof CollapsibleRoot>>, "children"> & {
  readonly label: ReactNode
  /** Stays at the end of the line, such as a count or the current value. */
  readonly trailing?: ReactNode
  readonly children: ReactNode
}

/**
 * A quiet line that shows its content in place. Use it for settings and details most visits do not need, instead of a
 * native `details` element.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Disclosure({ label, trailing, children, ...props }: DisclosureProps) {
  return (
    <Collapsible {...props}>
      <div className="flex min-h-7 items-center gap-3">
        <CollapsibleTrigger chevron={false} className="gap-1.5 text-[13px] leading-5">
          <ChevronRightIcon
            aria-hidden="true"
            className="size-3.5 text-icon transition-[rotate] duration-200 ease-swift group-data-open/collapsible:rotate-90 motion-reduce:transition-none"
          />
          {label}
        </CollapsibleTrigger>
        {trailing ? <span className="ms-auto text-xs text-fg-muted tabular">{trailing}</span> : null}
      </div>
      {/* The panel clips while it grows, so it reaches past its content to leave room for a field's ring. */}
      <CollapsiblePanel className="-mx-1.5 -mb-1.5" panelClassName="grid gap-3 px-1.5 pt-2.5 pb-1.5">
        {children}
      </CollapsiblePanel>
    </Collapsible>
  )
}
