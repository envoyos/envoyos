/**
 * Toggle example: alignment and text style groups that format a paragraph.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { AlignCenterIcon, AlignLeftIcon, AlignRightIcon, BoldIcon, ItalicIcon, UnderlineIcon } from "@envoyos/ui/icons"
import { cn } from "@envoyos/ui/lib/cn"
import { ToggleIcon } from "@envoyos/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@envoyos/ui/toggle-group"

/**
 * Alignment and text style groups that format a paragraph.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function TextControls() {
  const [align, setAlign] = useState<Array<string>>(["left"])
  const [styles, setStyles] = useState<Array<string>>(["bold"])

  return (
    <div className="flex w-full max-w-[420px] flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {/* deselectable={false} keeps one alignment pressed. */}
        <ToggleGroup value={align} onValueChange={setAlign} deselectable={false} aria-label="Alignment">
          <ToggleGroupItem value="left" aria-label="Align left">
            <ToggleIcon>
              <AlignLeftIcon aria-hidden="true" />
            </ToggleIcon>
          </ToggleGroupItem>
          <ToggleGroupItem value="center" aria-label="Align center">
            <ToggleIcon>
              <AlignCenterIcon aria-hidden="true" />
            </ToggleIcon>
          </ToggleGroupItem>
          <ToggleGroupItem value="right" aria-label="Align right">
            <ToggleIcon>
              <AlignRightIcon aria-hidden="true" />
            </ToggleIcon>
          </ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup multiple value={styles} onValueChange={setStyles} aria-label="Text style">
          <ToggleGroupItem value="bold" aria-label="Bold">
            <ToggleIcon>
              <BoldIcon aria-hidden="true" />
            </ToggleIcon>
          </ToggleGroupItem>
          <ToggleGroupItem value="italic" aria-label="Italic">
            <ToggleIcon>
              <ItalicIcon aria-hidden="true" />
            </ToggleIcon>
          </ToggleGroupItem>
          <ToggleGroupItem value="underline" aria-label="Underline">
            <ToggleIcon>
              <UnderlineIcon aria-hidden="true" />
            </ToggleIcon>
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <p
        className={cn(
          "rounded-lg bg-bg-2 px-4 py-3 text-[15px] leading-[22px] text-fg shadow-hairline",
          align.includes("center") && "text-center",
          align.includes("right") && "text-right",
          styles.includes("bold") && "font-semibold",
          styles.includes("italic") && "italic",
          styles.includes("underline") && "underline underline-offset-4"
        )}
      >
        The launch moves to Thursday so the team can finish the onboarding emails.
      </p>
    </div>
  )
}
