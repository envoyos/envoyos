/**
 * Row layout for lists of accounts, people and posts.
 * @stability unstable
 * @since 0.0.1
 */
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps, ReactNode } from "react"

import { cn } from "./lib/cn.ts"

/**
 * A state layer painted over whatever surface the row has, so hover works on every variant. Rows
 * never scale on press: only buttons and small controls do.
 */
const hoverLayer =
  "hover:bg-[linear-gradient(var(--color-hover),var(--color-hover))] active:bg-[linear-gradient(var(--color-pressed),var(--color-pressed))]"

// An ItemLink covers the row and draws no outline of its own, so the row rings it, interactive or not.
/**
 * Class names for `Item`. `variant` defaults to `plain`, `size` to `md`, and `interactive` to `false`. Interactive
 * rows get a hover and pressed layer and a focus ring.
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const itemVariants = cva(
  "group/item relative flex w-full items-center gap-3 text-left has-[[data-slot=item-link]:focus-visible]:shadow-focus has-[[data-slot=item-link]:focus-visible]:outline-hidden",
  {
    variants: {
      variant: {
        plain: "rounded-md",
        outline: "rounded-xl shadow-hairline",
        card:
          "rounded-xl bg-bg shadow-card [--surface:var(--color-bg)] dark:bg-bg-2 dark:[--surface:var(--color-bg-2)]",
        muted: "rounded-xl bg-field [--surface:var(--color-field)]"
      },
      size: {
        sm: "min-h-12 px-3 py-2",
        md: "min-h-14 px-4 py-3",
        lg: "min-h-[72px] px-4 py-4"
      },
      interactive: {
        true: `cursor-pointer outline-none transition-shadow duration-150 focus-ring ${hoverLayer}`,
        false: ""
      }
    },
    defaultVariants: { variant: "plain", size: "md", interactive: false }
  }
)

/**
 * Props for `Item`. `media` leads the row and `actions` trails it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ItemProps =
  & Omit<ComponentProps<"div">, "title">
  & VariantProps<typeof itemVariants>
  & {
    readonly media?: ReactNode
    readonly title: ReactNode
    readonly description?: ReactNode
    /** Right side: a value, a badge, buttons. */
    readonly actions?: ReactNode
  }

/**
 * A row with media, a title, a line under it and actions: accounts, people, posts.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Item({
  media,
  title,
  description,
  actions,
  variant,
  size,
  interactive,
  className,
  ...props
}: ItemProps) {
  return (
    <div
      {...props}
      data-slot="item"
      className={cn(itemVariants({ variant, size, interactive }), className)}
    >
      {media ? <div className="flex shrink-0 items-center">{media}</div> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="truncate text-base leading-5 font-medium text-fg">{title}</div>
        {description ? <div className="truncate text-sm leading-[18px] text-fg-muted">{description}</div> : null}
      </div>
      {actions ? <div className="relative z-10 flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/**
 * Joins `Item` rows into one card with hairline dividers between them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ItemGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn(
        "flex flex-col overflow-hidden rounded-xl bg-bg shadow-card [--surface:var(--color-bg)] dark:bg-bg-2 dark:[--surface:var(--color-bg-2)]",
        // Rows lose their own corners and draw focus inside, where the clipped card can't hide it.
        "*:rounded-none [&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)] [&>[data-slot=item]:focus-visible]:shadow-[inset_0_0_0_2px_var(--color-accent)] [&>[data-slot=item]:has([data-slot=item-link]:focus-visible)]:shadow-[inset_0_0_0_2px_var(--color-accent)]",
        className
      )}
    />
  )
}

/**
 * The item's title as a real link that covers the whole row, so the row is one tab stop that opens
 * with Enter. Actions stay above it and keep their own clicks.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ItemLink({ className, children, ...props }: ComponentProps<"a">) {
  return (
    <a
      {...props}
      data-slot="item-link"
      className={cn(
        "text-inherit no-underline outline-none after:absolute after:inset-0 after:content-['']",
        className
      )}
    >
      {children}
    </a>
  )
}
