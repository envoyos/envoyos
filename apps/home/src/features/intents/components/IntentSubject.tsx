/**
 * What the source app handed over: its text, its file or the reference it points at.
 * @stability unstable
 * @since 0.0.1
 */
import type { Described } from "@envoyos/sdk/Intents"
import { useFormat } from "@envoyos/ui/format-provider"

/**
 * The subject of an intent, as the owner checks it before picking an app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IntentSubject({ subject }: { readonly subject: Described }) {
  const format = useFormat()

  return (
    <div className="grid gap-2">
      {subject.text !== undefined && (
        <blockquote className="max-h-48 overflow-auto rounded-xl bg-bg-2 p-3 leading-5 wrap-anywhere whitespace-pre-wrap">
          {subject.text}
        </blockquote>
      )}
      {subject.file && (
        <div className="grid gap-0.5 rounded-xl bg-bg-2 p-3">
          <p className="truncate font-medium text-ink">{subject.file.name}</p>
          <p className="text-xs text-fg-muted">{format.bytes(subject.file.bytes)}, {subject.file.mediaType}</p>
        </div>
      )}
      {subject.reference && <code className="truncate rounded-xl bg-bg-2 p-3 text-xs">{subject.reference}</code>}
    </div>
  )
}
