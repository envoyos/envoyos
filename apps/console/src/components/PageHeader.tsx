/**
 * The page column and the header row that holds a page's actions, so every screen aligns them to one gutter.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

// Lists use the full content width. Pages made of panels, such as Settings, and forms keep lines short enough to read.
const widths = {
  list: "",
  panels: " max-w-[1040px]",
  form: " max-w-[720px]"
} as const

/**
 * The kinds of page, each with one maximum width.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PageKind = keyof typeof widths

/**
 * The content column of a page: the gutter, the top spacing and the width of its kind. Layout inside it, such as a grid
 * and its gaps, comes from `className`.
 *
 * ```tsx
 * <PageColumn kind="panels" className="grid gap-6 pb-16">
 *   <PageHeader title="System updates" actions={<Button>Check for updates</Button>} />
 * </PageColumn>
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PageColumn({ kind, className = "", ...props }: ComponentProps<"div"> & { kind: PageKind }) {
  return (
    <div
      {...props}
      className={"mx-auto w-full min-w-0 px-3 pt-4 @min-[720px]:px-[22px] @min-[720px]:pt-5" + widths[kind] + " " +
        className}
    />
  )
}

/**
 * The row at the top of a page or section: an optional title, then `children` such as filters or a note, then the
 * actions at the end. The actions take the rest of the row, so a full-width field among them fills the row once it
 * wraps. The page `h1` stays in the shell header, so the title here is an `h2`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PageHeader({ title, actions, children }: {
  title?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
      {title && <h2 className="flex items-center gap-2 text-sm font-medium text-ink">{title}</h2>}
      {children}
      {actions && <div className="flex grow flex-wrap items-center justify-end gap-2">{actions}</div>}
    </header>
  )
}
