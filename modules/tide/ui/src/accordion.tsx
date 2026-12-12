import type { ComponentProps, ReactNode } from "react"

import {
  Accordion as AccordionRoot,
  AccordionHeader,
  AccordionItem as AccordionItemPrimitive,
  AccordionPanel as AccordionPanelPrimitive,
  AccordionTrigger as AccordionTriggerPrimitive
} from "@ui-sdk/react/accordion"
import { cva, type VariantProps } from "class-variance-authority"
import { PlusIcon } from "lucide-react"

import { cn } from "./lib/cn.ts"
import type { WithClass, WithNode } from "./lib/display-types.ts"

export const accordionVariants = cva("flex w-full flex-col", {
  variants: {
    variant: {
      /** FAQ style: each item a beige pill that warms when open. */
      cards: "gap-2.5",
      /** Settings style: one card, rows divided; a step above the page in dark. */
      grouped:
        "overflow-hidden rounded-xl bg-bg shadow-card [--surface:var(--color-bg)] dark:bg-bg-2 dark:[--surface:var(--color-bg-2)]",
      plain: ""
    }
  },
  defaultVariants: { variant: "cards" }
})

export type AccordionProps =
  & WithClass<ComponentProps<typeof AccordionRoot>>
  & VariantProps<typeof accordionVariants>

export function Accordion({ className, variant, ...props }: AccordionProps) {
  return (
    <AccordionRoot
      {...props}
      data-variant={variant ?? "cards"}
      className={cn("group/accordion", accordionVariants({ variant }), className)}
    />
  )
}

export function AccordionItem({
  className,
  ...props
}: WithClass<ComponentProps<typeof AccordionItemPrimitive>>) {
  return (
    <AccordionItemPrimitive
      {...props}
      className={cn(
        "transition-colors duration-200",
        "group-data-[variant=cards]/accordion:rounded-xl group-data-[variant=cards]/accordion:bg-beige group-data-[variant=cards]/accordion:data-open:bg-pill",
        "group-data-[variant=grouped]/accordion:[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]",
        "group-data-[variant=plain]/accordion:border-b group-data-[variant=plain]/accordion:border-hairline",
        className
      )}
    />
  )
}

export type AccordionTriggerProps = WithNode<ComponentProps<typeof AccordionTriggerPrimitive>> & {
  readonly icon?: ReactNode
}

/** The plus turns into a cross on the swift curve, which overshoots a touch like a spring. */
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
          className="grid size-7 shrink-0 place-items-center rounded-full bg-bg text-fg transition-[rotate,background-color] duration-[350ms] ease-swift group-data-open/trigger:rotate-45 motion-reduce:transition-none group-data-[variant=cards]/accordion:dark:bg-field-2 group-data-[variant=grouped]/accordion:bg-transparent group-data-[variant=grouped]/accordion:text-icon group-data-[variant=plain]/accordion:bg-transparent group-data-[variant=plain]/accordion:text-icon"
        >
          {icon ?? <PlusIcon className="size-3.5" strokeWidth={2.4} />}
        </span>
      </AccordionTriggerPrimitive>
    </AccordionHeader>
  )
}

export function AccordionPanel({
  className,
  children,
  ...props
}: WithNode<ComponentProps<typeof AccordionPanelPrimitive>>) {
  return (
    <AccordionPanelPrimitive
      {...props}
      className="h-(--accordion-panel-height) overflow-hidden opacity-100 transition-[height,opacity] duration-300 ease-snappy starting:h-0 starting:opacity-0 ending:h-0 ending:opacity-0 ending:duration-200 motion-reduce:transition-none"
    >
      <div
        className={cn(
          "text-[15px] leading-6 text-fg-muted",
          "group-data-[variant=cards]/accordion:px-6 group-data-[variant=cards]/accordion:pb-6",
          "group-data-[variant=grouped]/accordion:px-4 group-data-[variant=grouped]/accordion:pb-4",
          "group-data-[variant=plain]/accordion:pb-4",
          className
        )}
      >
        {children}
      </div>
    </AccordionPanelPrimitive>
  )
}
