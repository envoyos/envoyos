/**
 * The permission checkboxes of a guest invitation or approval.
 * @stability unstable
 * @since 0.0.1
 */
import { Checkbox } from "@envoyos/ui/checkbox"

import { humanize } from "../../../lib/humanize.ts"

/**
 * One checkbox per action a guest may be given. `update` receives the new selection.
 * @internal
 */
export function GuestActions({ available, selected, update }: {
  available: ReadonlyArray<string>
  selected: ReadonlyArray<string>
  update: (values: ReadonlyArray<string>) => void
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1">Permissions</legend>
      {available.map((action) => (
        <label
          key={action}
          className="flex! min-w-0 min-h-9 items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-hover wrap-anywhere"
        >
          <Checkbox
            checked={selected.includes(action)}
            onCheckedChange={(checked) =>
              update(checked ? [...selected, action] : selected.filter((item) => item !== action))}
          />
          <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
            {humanize(action)}
            <code className="text-fg-muted">{action}</code>
          </span>
        </label>
      ))}
      {!selected.some((action) => /\.(read|list)$/.test(action)) && (
        <p role="alert" className="text-xs text-danger">Keep at least one read or list permission.</p>
      )}
    </fieldset>
  )
}
