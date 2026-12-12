import { type ComponentProps, type ReactNode, useMemo } from "react"

import { cva, type VariantProps } from "class-variance-authority"
import { motion, useReducedMotion } from "motion/react"

import { cn } from "./lib/cn.ts"
import { ease } from "./lib/motion.ts"

/*
 * Each variant also names its colour as `--surface`, so children that ring themselves in the surface
 * (a stacked avatar) match it. In dark, the elevated card steps up from the page with a white ring and
 * a small drop (Aave).
 */
export const cardVariants = cva("relative flex flex-col rounded-xl text-fg", {
  variants: {
    variant: {
      elevated: "bg-bg shadow-card [--surface:var(--color-bg)] dark:bg-bg-2 dark:[--surface:var(--color-bg-2)]",
      outline: "bg-bg shadow-hairline [--surface:var(--color-bg)]",
      flat: "bg-beige [--surface:var(--color-beige)]",
      field: "bg-field [--surface:var(--color-field)]"
    },
    // A clickable card lifts its shadow on hover and nothing else: no fill, no press scale (only
    // buttons and small controls scale), so the card never changes size or colour under the pointer.
    interactive: {
      true: "cursor-pointer outline-none transition-shadow duration-200 ease-snappy hover:shadow-raised focus-ring",
      false: ""
    }
  },
  defaultVariants: { variant: "elevated", interactive: false }
})

export type CardProps = ComponentProps<"div"> & VariantProps<typeof cardVariants>

export function Card({ className, variant, interactive, ...props }: CardProps) {
  return (
    <div
      {...props}
      data-slot="card"
      className={cn(cardVariants({ variant, interactive }), className)}
    />
  )
}

export function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("flex flex-col gap-1 px-5 pt-5", className)} />
}

export function CardTitle({ className, children, ...props }: ComponentProps<"h3">) {
  return (
    <h3
      {...props}
      className={cn("text-base leading-5 font-semibold tracking-[-0.012em] text-fg", className)}
    >
      {children}
    </h3>
  )
}

export function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cn("text-sm leading-5 text-fg-muted", className)} />
}

export function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("px-5 py-4", className)} />
}

export function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("flex items-center gap-2 px-5 pb-5", className)} />
}

const REVEAL_FROM = {
  opacity: 0,
  scale: 0.8,
  rotateX: 40,
  filter: "grayscale(1) brightness(1.1)"
} as const
const REVEAL_TO = {
  opacity: 1,
  scale: 1,
  rotateX: 0,
  filter: "grayscale(0) brightness(1)"
} as const
const REVEAL = { duration: 0.8, ease: ease.overshoot } as const
const SHINE_FROM = { x: "-120%" } as const
const SHINE_TO = { x: "120%" } as const
const SHINE = { duration: 1.1, delay: 0.35, ease: ease.snappy } as const

export type NameCardProps = {
  readonly name: string
  /** Card colour. White text sits on it, so pick one dark enough. */
  readonly color?: string
  readonly status?: ReactNode
  readonly count?: number
  readonly countLabel?: string
  readonly mark?: ReactNode
  /** Flips the card up out of grey with a shine passing over it. */
  readonly reveal?: boolean
  readonly className?: string
}

/** An account as an object: the hero of an account page and the deck on the account picker. */
export function NameCard({
  name,
  color = "var(--color-accent-solid)",
  status,
  count,
  countLabel = "members",
  mark,
  reveal = false,
  className
}: NameCardProps) {
  const reduced = useReducedMotion()
  const animate = reveal && !reduced
  const surface = useMemo(() => ({ backgroundColor: color }), [color])
  return (
    <div className={cn("perspective-[1000px]", className)}>
      <motion.div
        initial={animate ? REVEAL_FROM : false}
        animate={REVEAL_TO}
        transition={REVEAL}
        className="relative flex aspect-[1.69] w-full min-w-60 flex-col justify-between overflow-hidden rounded-[22px] p-[18px] text-white shadow-raised"
        style={surface}
      >
        {animate ?
          (
            <motion.span
              aria-hidden="true"
              initial={SHINE_FROM}
              animate={SHINE_TO}
              transition={SHINE}
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,transparent_30%,rgb(255_255_255/0.4)_50%,transparent_70%)]"
            />
          ) :
          null}
        <div className="flex items-center justify-between">
          {mark ?? <DefaultMark />}
          {status}
        </div>
        <div className="flex items-end justify-between gap-3">
          <span className="truncate font-display text-[26px] leading-none font-semibold tracking-[-0.025em]">
            {name}
          </span>
          {count === undefined ?
            null :
            (
              <span className="shrink-0 text-right text-xl leading-none font-semibold tabular tracking-[-0.02em]">
                {count}
                <span className="mt-1 block text-xs font-medium tracking-normal opacity-80">
                  {countLabel}
                </span>
              </span>
            )}
        </div>
      </motion.div>
    </div>
  )
}

function DefaultMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="4" y="4" width="28" height="28" rx="9.5" fill="#fff" />
      <circle cx="34" cy="34" r="8.5" fill="#fff" fillOpacity="0.6" />
    </svg>
  )
}
