/**
 * An ID shown in monospace, optionally as a link, with a copy button.
 * @stability unstable
 * @since 0.0.1
 */
import { CopyButton } from "./copy-button.tsx"

/**
 * A long identifier, truncated, with its full value in the title and a button that copies it.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Identifier({ value, href }: { readonly value: string; readonly href?: string | undefined }) {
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
      <CopyButton
        value={value}
        label="Copy ID"
        failedLabel="Couldn’t copy. Select the ID to copy it manually."
        iconOnly
        className="shrink-0 text-fg-muted"
      />
    </span>
  )
}
