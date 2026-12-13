import { useState } from "react"
import { IconButton } from "./icon-button.tsx"
import { CheckIcon, CopyIcon } from "./icons.tsx"

export function Identifier({ value, href }: { value: string; href?: string | undefined }) {
  const [feedback, setFeedback] = useState("")
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setFeedback("Copied")
    } catch {
      setFeedback("Couldn’t copy. Select the ID to copy it manually.")
    }
  }
  return (
    <span className="relative inline-flex max-w-full items-center gap-1 align-middle">
      {href
        ? (
          <a
            href={href}
            title={value}
            className="truncate max-w-44 font-mono text-xs hover:text-accent hover:underline"
          >
            {value}
          </a>
        )
        : <code title={value} className="select-all text-xs truncate max-w-44">{value}</code>}
      <IconButton aria-label="Copy ID" className="size-6 shrink-0" onClick={copy} onBlur={() => setFeedback("")}>
        {feedback === "Copied" ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
      </IconButton>
      <span role="status" className={feedback === "Copied" ? "sr-only" : "text-xs text-fg-muted"}>{feedback}</span>
    </span>
  )
}
