/**
 * Tooltip example: a copy button whose tooltip says whether the copy worked, without closing.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { CheckIcon, CopyIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"
import { useEffect, useState } from "react"

const LINK = "https://app.example.com/p/website"

const LABELS = { idle: "Copy link", copied: "Copied", failed: "Couldn’t copy" } as const

/**
 * A copy button whose tooltip says whether the copy worked, without closing.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function CopyFeedback() {
  const [state, setState] = useState<keyof typeof LABELS>("idle")

  useEffect(() => {
    if (state === "idle") return

    const timer = setTimeout(() => setState("idle"), 1500)

    return () => clearTimeout(timer)
  }, [state])

  const copy = () => {
    navigator.clipboard.writeText(LINK).then(
      () => setState("copied"),
      () => setState("failed")
    )
  }

  return (
    <Tooltip closeOnPress={false}>
      <TooltipTrigger
        className={buttonVariants({ variant: "soft", size: "icon" })}
        onClick={copy}
        aria-label={LABELS[state]}
      >
        {state === "copied" ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
      </TooltipTrigger>
      <TooltipContent>
        <TextMorph>{LABELS[state]}</TextMorph>
      </TooltipContent>
    </Tooltip>
  )
}
