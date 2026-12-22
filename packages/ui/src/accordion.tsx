/**
 * Accordion with three looks: separate cards, one grouped card, or plain rows. Built on the UI SDK accordion.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import {
  Accordion as AccordionRoot,
  AccordionHeader,
  AccordionItem as AccordionItemPrimitive,
  AccordionPanel as AccordionPanelPrimitive,
  AccordionTrigger as AccordionTriggerPrimitive
} from "@ui-sdk/react/accordion"
import { cva, type VariantProps } from "class-variance-authority"
import { PlusIcon } from "./icons.tsx"

import { type ClassNameProp, cn, type WithNode } from "./lib/cn.ts"

/**
 * Class names for the accordion root. `variant` is `cards` (default), `grouped` or `plain`.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const accordionVariants = cva("flex w-full flex-col", {
  variants: {
    variant: {
      /** FAQ style: each item a flat pill that darkens a step when open. */
      cards: "gap-2.5",
      /** Settings style: one card, rows divided; a step above the page in dark. */
      grouped: "overflow-hidden rounded-xl panel-surface bg-panel shadow-card [--surface:var(--color-panel)]",
      plain: ""
    }
  },
  defaultVariants: { variant: "cards" }
})

/**
 * Props for `Accordion`. `variant` picks the look and defaults to `cards`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type AccordionProps =
  & ClassNameProp<ComponentProps<typeof AccordionRoot>>
  & VariantProps<typeof accordionVariants>

/**
 * Stack of collapsible items. It writes the variant to `data-variant` so items, triggers and panels restyle
 * themselves to match.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Accordion({ className, variant, ...props }: AccordionProps) {
  return (
    <AccordionRoot
      {...props}
      data-variant={variant ?? "cards"}
      className={cn("group/accordion", accordionVariants({ variant }), className)}
    />
  )
}

/**
 * One collapsible section. Its fill and dividers follow the parent `Accordion` variant.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AccordionItem({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof AccordionItemPrimitive>>) {
  return (
    <AccordionItemPrimitive
      {...props}
      className={cn(
        "transition-colors duration-200",
        "group-data-[variant=cards]/accordion:rounded-xl group-data-[variant=cards]/accordion:bg-surface-flat group-data-[variant=cards]/accordion:data-open:bg-pill",
        "group-data-[variant=grouped]/accordion:[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]",
        "group-data-[variant=plain]/accordion:border-b group-data-[variant=plain]/accordion:border-hairline",
        className
      )}
    />
  )
}

/**
 * Props for `AccordionTrigger`. `icon` replaces the default plus.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type AccordionTriggerProps = WithNode<ComponentProps<typeof AccordionTriggerPrimitive>> & {
  readonly icon?: ReactNode
}

/**
 * The plus rotates in place to keep both states aligned.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AccordionTrigger({ className, children, icon, ...props }: AccordionTriggerProps) {
  return (
    <AccordionHeader className="m-0">
      <AccordionTriggerPrimitive
        {...props}
        className={cn(
          "group/trigger flex w-full items-center justify-between gap-4 rounded-sm text-left font-semibold tracking-[-0.014em] text-fg outline-none focus-ring data-disabled:pointer-events-none data-disabled:opacity-45",
          // The header element between item and trigger has no radius to inherit, so the card's is named here.
          "group-data-[variant=cards]/accordion:rounded-xl group-data-[variant=cards]/accordion:px-6 group-data-[variant=cards]/accordion:py-5 group-data-[variant=cards]/accordion:text-[17px]",
          "group-data-[variant=grouped]/accordion:rounded-none",
          // Rows inside the clipped card draw their focus ring inside.
          "transition-colors duration-100 group-data-[variant=grouped]/accordion:min-h-14 group-data-[variant=grouped]/accordion:px-4 group-data-[variant=grouped]/accordion:py-3 group-data-[variant=grouped]/accordion:font-medium group-data-[variant=grouped]/accordion:hover:bg-hover group-data-[variant=grouped]/accordion:focus-visible:shadow-[inset_0_0_0_2px_var(--color-accent)]",
          "group-data-[variant=plain]/accordion:py-4 group-data-[variant=plain]/accordion:hover:text-ink",
          className
        )}
      >
        {children}
        <span
          aria-hidden="true"
          className="grid size-7 shrink-0 place-items-center rounded-full bg-action text-fg transition-[rotate,background-color] duration-[350ms] ease-swift group-data-open/trigger:rotate-45 motion-reduce:transition-none group-data-[variant=cards]/accordion:dark:bg-field-2 group-data-[variant=grouped]/accordion:bg-transparent group-data-[variant=grouped]/accordion:text-icon group-data-[variant=plain]/accordion:bg-transparent group-data-[variant=plain]/accordion:text-icon"
        >
          {icon ?? <PlusIcon className="size-3.5" strokeWidth={2.4} />}
        </span>
      </AccordionTriggerPrimitive>
    </AccordionHeader>
  )
}

/**
 * `className` styles the animated panel; `panelClassName` styles the padded box inside it that holds the content.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AccordionPanel({
  className,
  panelClassName,
  children,
  ...props
}: WithNode<ComponentProps<typeof AccordionPanelPrimitive>> & { readonly panelClassName?: string }) {
  return (
    <AccordionPanelPrimitive
      {...props}
      className={cn(
        "h-(--accordion-panel-height) overflow-hidden opacity-100 transition-[height,opacity] duration-150 ease-snappy starting:h-0 starting:opacity-0 ending:h-0 ending:opacity-0 ending:duration-200 motion-reduce:transition-none",
        className
      )}
    >
      <div
        className={cn(
          "text-[15px] leading-6 text-fg-muted",
          "group-data-[variant=cards]/accordion:px-6 group-data-[variant=cards]/accordion:pb-6",
          "group-data-[variant=grouped]/accordion:px-4 group-data-[variant=grouped]/accordion:pb-4",
          "group-data-[variant=plain]/accordion:pb-4",
          panelClassName
        )}
      >
        {children}
      </div>
    </AccordionPanelPrimitive>
  )
}
