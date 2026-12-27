/**
 * What a request sends to a service, one line for each field.
 * @stability unstable
 * @since 0.0.1
 */
import { humanize } from "../../../lib/humanize.ts"

const shown = (value: unknown) =>
  typeof value === "string" || typeof value === "number"
    ? String(value)
    : typeof value === "boolean"
    ? value ? "Yes" : "No"
    : Array.isArray(value) && value.every((item) => typeof item === "string")
    ? value.join(", ")
    : JSON.stringify(value, null, 2)

/**
 * The fields of `input` in full. Nothing is cut, since the owner approves exactly this.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RequestInput({ input }: { input: Readonly<Record<string, unknown>> }) {
  const fields = Object.entries(input)
  if (!fields.length) return <p className="text-xs text-fg-muted">Sends nothing.</p>

  return (
    <dl className="grid max-h-72 gap-2 overflow-auto overscroll-contain text-[13px]">
      {fields.map(([name, value]) => (
        <div key={name} className="grid gap-x-3 gap-y-0.5 sm:grid-cols-[7rem_minmax(0,1fr)]">
          <dt className="text-fg-muted" title={name}>{humanize(name)}</dt>
          <dd className="min-w-0 whitespace-pre-wrap wrap-anywhere">{shown(value)}</dd>
        </div>
      ))}
    </dl>
  )
}
