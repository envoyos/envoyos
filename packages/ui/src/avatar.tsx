/**
 * Avatar and avatar group. An avatar shows a person's image, or their initial on a color picked from their name.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar as AvatarRoot, AvatarFallback, AvatarImage } from "@ui-sdk/react/avatar"
import { cva, type VariantProps } from "class-variance-authority"
import { Children, type ComponentProps, createContext, type ReactNode, use, useMemo } from "react"

import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { initialsOf } from "./lib/initials.ts"
import { colorFor, inkOn } from "./lib/ink.ts"

/**
 * Class names for the avatar surface. `size` runs from `xs` to `xl` and defaults to `md`. `shape` is `circle`
 * (default) or `square`.
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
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

/**
 * Props for `Avatar`. Every other prop passes through to the root element.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type AvatarProps =
  & Omit<ComponentProps<typeof AvatarRoot>, "className" | "children">
  & VariantProps<typeof avatarVariants>
  & {
    /** Seeds the fallback colour and initial, like `Mira Okafor`. */
    readonly name: string
    readonly src?: string
    readonly color?: string
    /** A visible name sits beside it, so screen readers skip the avatar instead of reading the name twice. */
    readonly decorative?: boolean
    readonly className?: string
    readonly children?: ReactNode
  }

// An `AvatarGroup`'s size, which its avatars take unless they set their own.
const GroupSizeContext = createContext<AvatarProps["size"]>(undefined)

/**
 * Shows the image once it loads; until then, or if it fails, the initial on a colour picked from the name. Either
 * one is an image named after the person, unless `decorative`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Avatar({
  name,
  src,
  color,
  decorative = false,
  size,
  shape,
  className,
  children,
  ...props
}: AvatarProps) {
  const groupSize = use(GroupSizeContext)
  const fill = color ?? colorFor(name)
  const surface = useMemo(() => ({ backgroundColor: fill, color: inkOn(fill) }), [fill])

  return (
    <AvatarRoot
      {...props}
      {...(decorative ? { "aria-hidden": true } : {})}
      className={cn(avatarVariants({ size: size ?? groupSize, shape }), className)}
    >
      {src ?
        (
          <AvatarImage
            src={src}
            alt={decorative ? "" : name}
            // Profile images often come from third-party hosts; withhold the page address.
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover opacity-0 data-[loading-status=loaded]:opacity-100"
          />
        ) :
        null}
      <AvatarFallback
        {...(decorative ? {} : { role: "img", "aria-label": name })}
        style={surface}
        className="grid size-full place-items-center leading-none"
      >
        {children ?? initialsOf(name)}
      </AvatarFallback>
    </AvatarRoot>
  )
}

/**
 * Props for `AvatarGroup`. Every other prop passes through to the wrapping `div`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type AvatarGroupProps = ComponentProps<"div"> & {
  /** How many to show before collapsing the rest into a `+N` chip. */
  readonly max?: number
  /** Sizes every avatar that sets no size of its own, and the `+N` chip. */
  readonly size?: VariantProps<typeof avatarVariants>["size"]
}

/**
 * Overlapping avatars, each ringed in the surface colour so the overlap reads as layers. The ring reads
 * `--surface`, which cards and lists set to their own colour, and falls back to the page.
 * @stability unstable
 * @category components
 * @since 0.0.1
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
  const labels = useUiLabels()

  return (
    <GroupSizeContext value={size}>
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
              role="img"
              aria-label={labels.moreCount?.(rest) ?? rest + " more"}
              className={cn(avatarVariants({ size }), "bg-field-2 font-semibold text-fg tabular")}
            >
              +{rest}
            </span>
          ) :
          null}
      </div>
    </GroupSizeContext>
  )
}
