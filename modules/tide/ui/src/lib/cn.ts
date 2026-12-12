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

export function cn(...inputs: Array<ClassValue>): string {
  return merge(clsx(inputs))
}
