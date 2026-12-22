/**
 * Class name merging and prop types for parts that take a `className`.
 * @stability unstable
 * @since 0.0.1
 */
import { type ClassValue, clsx } from "clsx"
import type { ReactNode } from "react"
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
 * A part's props with `className` narrowed to a string, so it merges through `cn`. Every kit wrapper takes its
 * `className` this way.
 *
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export type ClassNameProp<Props> = Omit<Props, "className"> & { readonly className?: string }

/**
 * As `ClassNameProp`, with plain children for wrappers that place them inside their own markup.
 *
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export type WithNode<Props> = ClassNameProp<Omit<Props, "children">> & { readonly children?: ReactNode }
