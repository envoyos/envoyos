import type { ReactNode } from "react"

import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      shadow: [
        {
          shadow: ["hairline", "card", "raised", "popover", "overlay", "menu", "knob", "focus"]
        }
      ]
    }
  }
})

/**
 * Joins class names and lets a later Tailwind class win over an earlier one of the same kind.
 *
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export function cn(...inputs: Array<ClassValue>): string {
  return merge(clsx(inputs))
}

/**
 * A ui-sdk part's props with `className` narrowed to a string, so it merges through `cn`.
 *
 * @stability stable
 * @category styling
 * @since 0.0.1
 */
export type WithClass<Props> = Omit<Props, "className"> & { readonly className?: string }

/**
 * As `WithClass`, with plain children for wrappers that place them inside their own markup.
 *
 * @stability stable
 * @category styling
 * @since 0.0.1
 */
export type WithNode<Props> = Omit<Props, "className" | "children"> & {
  readonly className?: string
  readonly children?: ReactNode
}
