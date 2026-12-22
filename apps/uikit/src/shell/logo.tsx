/**
 * The catalog's brand mark and its wordmark.
 * @stability unstable
 * @since 0.0.1
 */
import { cn } from "@envoyos/ui/lib/cn"
import { BrandMark } from "@envoyos/ui/logo"

/**
 * The brand mark alone, in ink. `size` is in pixels and defaults to 22.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Mark({ size = 22 }: { readonly size?: number }) {
  return <BrandMark size={size} className="text-ink" />
}

/**
 * The mark and "workspace UI". `wordmarkClassName` lets the sidebar fade the words in its icon rail.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Logo({ wordmarkClassName }: { readonly wordmarkClassName?: string }) {
  return (
    <span className="flex items-center gap-2 text-ink">
      <BrandMark size={22} className="shrink-0" />
      <span
        className={cn(
          "font-display text-[17px] font-semibold tracking-[-0.025em] whitespace-nowrap",
          wordmarkClassName
        )}
      >
        workspace <span className="text-fg-subtle">UI</span>
      </span>
    </span>
  )
}
