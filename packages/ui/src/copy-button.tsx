/**
 * A button that copies a value to the clipboard and says whether it worked.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useState } from "react"

import { Button, type ButtonProps } from "./button.tsx"
import { CheckIcon, CopyIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"

/** How long the copied or failed text shows before the button returns to its label, in milliseconds. */
const RESET_AFTER = 1500

// Outside a secure context (a LAN `http://` address, some webviews) `navigator.clipboard` is missing, and the
// selection copy command is the only way left.
function writeText(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value)

  const field = document.createElement("textarea")
  field.value = value
  field.setAttribute("readonly", "")
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0"
  document.body.append(field)
  field.select()
  const copied = document.execCommand("copy")
  field.remove()

  return copied ? Promise.resolve() : Promise.reject(new DOMException("Copy refused", "NotAllowedError"))
}

/**
 * Props for `CopyButton`. Every other `Button` prop passes through.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type CopyButtonProps = Omit<ButtonProps, "children" | "onClick" | "value"> & {
  /** The text to copy. */
  readonly value: string
  /** What the button says at rest, such as "Copy ID". */
  readonly label: string
  readonly copiedLabel?: string
  /** Shown when the browser refuses the clipboard write, so the reader can copy by hand. */
  readonly failedLabel?: string
  /** Show only the icon. The label still names the button. */
  readonly iconOnly?: boolean
  /**
   * Runs with the browser's error when it refuses the clipboard write, so the page can keep a lasting hint, such as
   * how to copy by hand. The button's own failed text still resets after 1.5 seconds.
   */
  readonly onCopyError?: (error: unknown) => void
}

/**
 * Copy `value` on press. The button shows `copiedLabel` or `failedLabel`, announces it through a status region, and
 * returns to `label` after 1.5 seconds. It renders the button and its status region as siblings.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CopyButton({
  value,
  label,
  copiedLabel,
  failedLabel,
  iconOnly = false,
  onCopyError,
  variant = "ghost",
  size,
  ...props
}: CopyButtonProps) {
  const labels = useUiLabels()
  // Each press is its own attempt, so a repeat copy restarts the reset and is announced again.
  const [outcome, setOutcome] = useState<{ readonly state: "idle" | "copied" | "failed"; readonly attempt: number }>(
    { state: "idle", attempt: 0 }
  )
  const state = outcome.state

  useEffect(() => {
    if (outcome.state === "idle") return

    const timer = setTimeout(() => setOutcome((current) => ({ ...current, state: "idle" })), RESET_AFTER)

    return () => clearTimeout(timer)
  }, [outcome])

  const copy = () => {
    const settle = (next: "copied" | "failed") =>
      setOutcome((current) => ({ state: next, attempt: current.attempt + 1 }))
    writeText(value).then(
      () => settle("copied"),
      (error: unknown) => {
        settle("failed")
        onCopyError?.(error)
      }
    )
  }

  const text = state === "copied" ?
    copiedLabel ?? labels.copied ?? "Copied" :
    state === "failed" ?
    failedLabel ?? labels.copyFailed ?? "Couldn’t copy" :
    label
  const icon = state === "copied" ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />

  return (
    <>
      <Button
        aria-label={iconOnly ? text : undefined}
        {...props}
        variant={variant}
        size={size ?? (iconOnly ? "icon-sm" : "sm")}
        onClick={copy}
      >
        {icon}
        {iconOnly ? null : text}
      </Button>
      {/* An icon-only button has nowhere to show a failure, so the status region shows it beside the button. */}
      <span role="status" className={iconOnly && state === "failed" ? "text-xs text-fg-muted" : "sr-only"}>
        {/* A new node per attempt, so a live region announces a repeat of the same text. */}
        {state === "idle" ? null : <span key={outcome.attempt}>{text}</span>}
      </span>
    </>
  )
}
