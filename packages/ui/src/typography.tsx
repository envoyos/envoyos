/**
 * Text styles on the kit's type scale, as class strings, as components, and as a prose wrapper.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Text styles on the kit's type scale. Headings use Inter with tighter tracking as they grow; body text
 * is Inter at 16/26. Each style is a class string too, so markup you don't render yourself,
 * like Markdown, can wear it through `Prose`.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const typography = {
  h1:
    "font-display text-[36px] leading-[42px] font-semibold tracking-[-0.032em] text-ink text-balance sm:text-[44px] sm:leading-[50px]",
  h2: "font-display text-[28px] leading-[34px] font-semibold tracking-[-0.026em] text-ink text-balance",
  h3: "font-display text-[22px] leading-[28px] font-semibold tracking-[-0.02em] text-ink text-balance",
  h4: "text-[17px] leading-6 font-semibold tracking-[-0.014em] text-ink",
  lead: "text-[19px] leading-[29px] tracking-[-0.014em] text-fg-muted text-pretty",
  p: "text-base leading-[26px] text-fg text-pretty",
  large: "text-[17px] leading-6 font-semibold tracking-[-0.014em] text-fg",
  small: "text-[13px] leading-[18px] font-medium text-fg",
  muted: "text-sm leading-5 text-fg-subtle",
  blockquote: "border-s-2 border-border-strong ps-5 text-[17px] leading-[27px] text-fg-muted italic",
  list: "flex flex-col gap-2 ps-6 text-base leading-[26px] text-fg marker:text-fg-subtle",
  code:
    "rounded-[6px] bg-field px-[0.35em] py-[0.15em] font-mono text-[0.875em] font-medium text-fg [overflow-wrap:anywhere]",
  link:
    "font-medium text-accent underline decoration-accent/35 underline-offset-[3px] transition-[text-decoration-color] hover:decoration-accent focus-ring rounded-[3px]"
} as const

/**
 * A `h1` in the `h1` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyH1({ className, children, ...props }: ComponentProps<"h1">) {
  return (
    <h1 {...props} className={cn(typography.h1, className)}>
      {children}
    </h1>
  )
}

/**
 * A `h2` in the `h2` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyH2({ className, children, ...props }: ComponentProps<"h2">) {
  return (
    <h2 {...props} className={cn(typography.h2, className)}>
      {children}
    </h2>
  )
}

/**
 * A `h3` in the `h3` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyH3({ className, children, ...props }: ComponentProps<"h3">) {
  return (
    <h3 {...props} className={cn(typography.h3, className)}>
      {children}
    </h3>
  )
}

/**
 * A `h4` in the `h4` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyH4({ className, children, ...props }: ComponentProps<"h4">) {
  return (
    <h4 {...props} className={cn(typography.h4, className)}>
      {children}
    </h4>
  )
}

/**
 * An intro `p`, larger and muted. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyLead({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cn(typography.lead, className)} />
}

/**
 * A `p` in the `p` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyP({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cn(typography.p, className)} />
}

/**
 * A `div` in the `large` text style, for a short emphasized line. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyLarge({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn(typography.large, className)} />
}

/**
 * A `small` in the `small` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographySmall({ className, ...props }: ComponentProps<"small">) {
  return <small {...props} className={cn(typography.small, className)} />
}

/**
 * A `p` in the `muted` text style, for secondary text. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyMuted({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cn(typography.muted, className)} />
}

/**
 * A `blockquote` in the `blockquote` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyBlockquote({ className, ...props }: ComponentProps<"blockquote">) {
  return <blockquote {...props} className={cn(typography.blockquote, className)} />
}

/**
 * A bulleted `ul` in the `list` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyList({ className, ...props }: ComponentProps<"ul">) {
  return <ul {...props} className={cn(typography.list, "list-disc", className)} />
}

/**
 * A numbered `ol` in the `list` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyOrderedList({ className, ...props }: ComponentProps<"ol">) {
  return <ol {...props} className={cn(typography.list, "list-decimal", className)} />
}

/**
 * A `code` in the `code` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyInlineCode({ className, ...props }: ComponentProps<"code">) {
  return <code {...props} className={cn(typography.code, className)} />
}

/**
 * An `a` in the `link` text style. Every other prop passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TypographyLink({ className, children, ...props }: ComponentProps<"a">) {
  return (
    <a {...props} className={cn(typography.link, className)}>
      {children}
    </a>
  )
}

/**
 * Styles plain HTML inside it, like rendered Markdown: headings, paragraphs, lists, quotes, code,
 * rules and tables, with rhythm between blocks. Tables scroll sideways inside a `<div>` wrapper
 * when they're wider than the column.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Prose({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn(
        "max-w-[68ch] min-w-0 text-base leading-[26px] text-fg [&>*+*]:mt-5",
        "[&_h1]:font-display [&_h1]:text-[36px] [&_h1]:leading-[42px] [&_h1]:font-semibold [&_h1]:tracking-[-0.032em] [&_h1]:text-ink [&_h1]:text-balance",
        "[&_h2]:font-display [&_h2]:text-[28px] [&_h2]:leading-[34px] [&_h2]:font-semibold [&_h2]:tracking-[-0.026em] [&_h2]:text-ink [&_h2]:text-balance [&>h2]:mt-12",
        "[&_h3]:font-display [&_h3]:text-[22px] [&_h3]:leading-[28px] [&_h3]:font-semibold [&_h3]:tracking-[-0.02em] [&_h3]:text-ink [&>h3]:mt-9",
        "[&_h4]:text-[17px] [&_h4]:leading-6 [&_h4]:font-semibold [&_h4]:tracking-[-0.014em] [&_h4]:text-ink [&>h4]:mt-7",
        "[&_p]:text-pretty [&_strong]:font-semibold [&_strong]:text-ink",
        "[&_a]:font-medium [&_a]:text-accent [&_a]:underline [&_a]:decoration-accent/35 [&_a]:underline-offset-[3px] [&_a:hover]:decoration-accent",
        "[&_ul]:list-disc [&_ol]:list-decimal [&_:is(ul,ol)]:flex [&_:is(ul,ol)]:flex-col [&_:is(ul,ol)]:gap-2 [&_:is(ul,ol)]:ps-6 [&_li]:marker:text-fg-subtle [&_li>:is(ul,ol)]:mt-2",
        "[&_blockquote]:border-s-2 [&_blockquote]:border-border-strong [&_blockquote]:ps-5 [&_blockquote]:text-[17px] [&_blockquote]:leading-[27px] [&_blockquote]:text-fg-muted [&_blockquote]:italic",
        "[&_:not(pre)>code]:rounded-[6px] [&_:not(pre)>code]:bg-field [&_:not(pre)>code]:px-[0.35em] [&_:not(pre)>code]:py-[0.15em] [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.875em] [&_:not(pre)>code]:font-medium [&_:not(pre)>code]:[overflow-wrap:anywhere]",
        "[&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-bg-2 [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-[13px] [&_pre]:leading-5 [&_pre]:shadow-hairline",
        "[&_hr]:my-10 [&_hr]:border-hairline",
        "[&_table]:w-full [&_table]:border-collapse [&_table]:text-sm [&_table]:tabular",
        "[&_th]:h-10 [&_th]:border-b [&_th]:border-border [&_th]:px-3 [&_th]:text-start [&_th]:text-[11px] [&_th]:font-semibold [&_th]:tracking-[0.06em] [&_th]:text-fg-subtle [&_th]:uppercase [&_th]:whitespace-nowrap",
        "[&_td]:h-11 [&_td]:border-b [&_td]:border-hairline [&_td]:px-3 [&_td]:align-middle [&_tr:last-child>td]:border-b-0",
        "[&_:is(th,td):first-child]:ps-0 [&_:is(th,td):last-child]:pe-0 [&_div:has(>table)]:overflow-x-auto",
        className
      )}
    />
  )
}
