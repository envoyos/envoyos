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
    <fieldset className="grid">
      <legend className="mb-1 font-medium">Permissions</legend>
      {available.map((action) => (
        <label
          key={action}
          className="flex! min-w-0 min-h-8 items-center gap-2 rounded-md px-2 text-[13px] hover:bg-hover wrap-anywhere"
        >
          <Checkbox
            checked={selected.includes(action)}
            onCheckedChange={(checked) =>
              update(checked ? [...selected, action] : selected.filter((item) => item !== action))}
          />
          {humanize(action)}
        </label>
      ))}
      {!selected.some((action) => /\.(read|list)$/.test(action)) && (
        <p role="alert" className="text-xs text-danger">Keep at least one permission to view.</p>
      )}
    </fieldset>
  )
}
