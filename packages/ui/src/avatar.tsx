import { Children, type ComponentProps, type ReactNode, useMemo } from "react"

import { Avatar as AvatarRoot, AvatarFallback, AvatarImage } from "@ui-sdk/react/avatar"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "./lib/cn.ts"
import { colorFor, initialsOf, inkOn } from "./lib/display-types.ts"

export const avatarVariants = cva(
  "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-white select-none",
  {
    variants: {
      size: {
        xs: "size-5 text-[10px]",
        sm: "size-7 text-xs",
        md: "size-9 text-sm",
        lg: "size-12 text-lg",
        xl: "size-16 text-2xl font-display"
      },
      shape: {
        circle: "rounded-full",
        square: "rounded-[30%]"
      }
    },
    defaultVariants: { size: "md", shape: "circle" }
  }
)

export type AvatarProps =
  & Omit<ComponentProps<typeof AvatarRoot>, "className" | "children">
  & VariantProps<typeof avatarVariants>
  & {
    /** Seeds the fallback colour and initial, like `Mira Okafor`. */
    readonly name: string
    readonly src?: string
    readonly color?: string
    readonly className?: string
    readonly children?: ReactNode
  }

/** Shows the image once it loads; until then, or if it fails, the initial on a colour picked from the name. */
export function Avatar({
  name,
  src,
  color,
  size,
  shape,
  className,
  children,
  ...props
}: AvatarProps) {
  const fill = color ?? colorFor(name)
  const surface = useMemo(() => ({ backgroundColor: fill, color: inkOn(fill) }), [fill])
  return (
    <AvatarRoot
      {...props}
      className={cn(avatarVariants({ size, shape }), className)}
    >
      {src ?
        (
          <AvatarImage
            src={src}
            alt={name}
            // Profile images often come from third-party hosts; withhold the page address.
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover opacity-0 data-[loading-status=loaded]:opacity-100"
          />
        ) :
        null}
      <AvatarFallback aria-label={name} style={surface} className="grid size-full place-items-center leading-none">
        {children ?? initialsOf(name)}
      </AvatarFallback>
    </AvatarRoot>
  )
}

export type AvatarGroupProps = ComponentProps<"div"> & {
  /** How many to show before collapsing the rest into a `+N` chip. */
  readonly max?: number
  readonly size?: VariantProps<typeof avatarVariants>["size"]
}

/**
 * Overlapping avatars, each ringed in the surface colour so the overlap reads as layers. The ring reads
 * `--surface`, which cards and lists set to their own colour, and falls back to the page.
 */
export function AvatarGroup({
  max = 4,
  size = "md",
  className,
  children,
  ...props
}: AvatarGroupProps) {
  const items = Children.toArray(children)
  const shown = items.slice(0, max)
  const rest = items.length - shown.length
  return (
    <div
      {...props}
      className={cn(
        "flex items-center -space-x-2 *:ring-[2.5px] *:ring-(--surface,var(--color-bg))",
        className
      )}
    >
      {shown}
      {rest > 0 ?
        (
          <span
            className={cn(avatarVariants({ size }), "bg-field-2 font-semibold text-fg tabular")}
          >
            +{rest}
          </span>
        ) :
        null}
    </div>
  )
}
