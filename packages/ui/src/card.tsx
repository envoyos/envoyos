/**
 * Card surfaces: the generic `Card` with its parts, and `NameCard` for accounts.
 * @stability unstable
 * @since 0.0.1
 */
import { renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { cva, type VariantProps } from "class-variance-authority"
import { m, useReducedMotion } from "motion/react"
import { type ComponentProps, type ReactNode, useMemo } from "react"

import { useFormat } from "./format-provider.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { inkOn } from "./lib/ink.ts"
import { KitMotion } from "./lib/lazy-motion.tsx"
import { ease } from "./lib/motion.ts"

/**
 * Each variant also names its colour as `--surface`, so children that ring themselves in the surface
 * (a stacked avatar) match it.
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const cardVariants = cva("relative flex flex-col rounded-xl text-fg", {
  variants: {
    variant: {
      elevated: "panel-surface bg-panel shadow-card [--surface:var(--color-panel)]",
      outline: "bg-bg shadow-hairline [--surface:var(--color-bg)]",
      flat: "bg-surface-flat [--surface:var(--color-surface-flat)]",
      field: "bg-field [--surface:var(--color-field)]"
    },
    interactive: {
      true:
        "cursor-pointer outline-none transition-[background-color,box-shadow] duration-150 hover:bg-[color-mix(in_srgb,var(--surface),var(--color-ink)_4%)] active:bg-[color-mix(in_srgb,var(--surface),var(--color-ink)_7%)] hover:shadow-raised focus-ring",
      false: ""
    }
  },
  defaultVariants: { variant: "elevated", interactive: false }
})

type CardLook = Omit<VariantProps<typeof cardVariants>, "interactive">

/**
 * A static card is a `div`. An interactive one must render a link or a button, so a keyboard reaches
 * it and a screen reader announces what it does.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type CardProps =
  & Omit<ComponentProps<"div">, "ref">
  & CardLook
  & (
    | { readonly interactive?: false; readonly render?: undefined }
    | {
      readonly interactive: true
      /** The link or button the card becomes, like `<a href="/workspaces/northwind" />`. It receives the card's props. */
      readonly render: RenderProp
    }
  )

/**
 * A surface that groups related content.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Card({ className, variant, interactive = false, render, ...props }: CardProps) {
  return renderElement(
    "div",
    { ...props, "data-slot": "card", className: cn(cardVariants({ variant, interactive }), className) },
    render
  )
}

/**
 * Top section of a card. Stacks the title and description.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("flex flex-col gap-1 px-5 pt-5", className)} />
}

/**
 * Props for `CardTitle`. `level` picks the heading element and defaults to 3.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type CardTitleProps = ComponentProps<"h3"> & { readonly level?: 2 | 3 | 4 }

/**
 * Heading for a card. Renders `h2`, `h3` or `h4` per `level`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CardTitle({ className, children, level = 3, ...props }: CardTitleProps) {
  const Heading = `h${level}` as const

  return (
    <Heading
      {...props}
      className={cn("text-[15px] leading-5 font-medium text-fg", className)}
    >
      {children}
    </Heading>
  )
}

/**
 * Supporting text under the title, in a muted color.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cn("text-sm leading-5 text-fg-muted", className)} />
}

/**
 * Main body of a card, padded to line up with the header and footer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("px-5 py-4", className)} />
}

/**
 * Bottom row of a card for actions. Lays children out in a row.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("flex items-center gap-2 px-5 pb-5", className)} />
}

const REVEAL_FROM = {
  opacity: 0,
  scale: 0.98,
  rotateX: 4,
  filter: "grayscale(1) brightness(1.1)"
} as const
const REVEAL_TO = {
  opacity: 1,
  scale: 1,
  rotateX: 0,
  filter: "grayscale(0) brightness(1)"
} as const
const REVEAL = { duration: 0.2, ease: ease.swift } as const
const SHINE_FROM = { x: "-120%" } as const
const SHINE_TO = { x: "120%" } as const
const SHINE = { duration: 0.25, delay: 0.05, ease: ease.snappy } as const

/**
 * Props for `NameCard`. `countLabel` defaults to the `members` UI label, which agrees with the count.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type NameCardProps = {
  readonly name: string
  /** Card colour, as `#rrggbb`. The text turns white or near-black, whichever reads better on it. */
  readonly color?: string
  readonly status?: ReactNode
  readonly count?: number
  readonly countLabel?: string
  readonly mark?: ReactNode
  /** Flips the card up out of grey with a shine passing over it. */
  readonly reveal?: boolean
  readonly className?: string
}

/**
 * An account as an object: the hero of an account page and the deck on the account picker.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NameCard({
  name,
  color,
  status,
  count,
  countLabel,
  mark,
  reveal = false,
  className
}: NameCardProps) {
  const labels = useUiLabels()
  const format = useFormat()
  const reduced = useReducedMotion()
  const animate = reveal && !reduced
  const surface = useMemo(() => (color ? { backgroundColor: color, color: inkOn(color) } : {}), [color])

  return (
    <div className={cn("perspective-[1000px]", className)}>
      <KitMotion>
        <m.div
          initial={animate ? REVEAL_FROM : false}
          animate={REVEAL_TO}
          transition={REVEAL}
          className={cn(
            "relative flex h-32 w-full flex-col justify-between overflow-hidden rounded-[10px] p-4 shadow-card",
            !color && "bg-panel text-fg"
          )}
          style={surface}
        >
          {animate ?
            (
              <m.span
                aria-hidden="true"
                initial={SHINE_FROM}
                animate={SHINE_TO}
                transition={SHINE}
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,transparent_30%,rgb(255_255_255/0.12)_50%,transparent_70%)]"
              />
            ) :
            null}
          <div className="flex items-center justify-between">
            {mark ?? <DefaultMark />}
            {status}
          </div>
          <div className="flex items-end justify-between gap-3">
            <span className="truncate font-display text-base leading-none font-semibold tracking-[-0.025em]">
              {name}
            </span>
            {count === undefined ?
              null :
              (
                <span className="shrink-0 text-right text-sm leading-none font-semibold tabular tracking-[-0.02em]">
                  {format.number(count)}
                  <span className="mt-1 block text-xs font-medium tracking-normal opacity-80">
                    {countLabel ?? labels.members?.(count) ?? (count === 1 ? "member" : "members")}
                  </span>
                </span>
              )}
          </div>
        </m.div>
      </KitMotion>
    </div>
  )
}

function DefaultMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="4" y="4" width="28" height="28" rx="9.5" fill="currentColor" />
      <circle cx="34" cy="34" r="8.5" fill="currentColor" fillOpacity="0.6" />
    </svg>
  )
}
