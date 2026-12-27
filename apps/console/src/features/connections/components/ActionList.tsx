/**
 * Operations as a short scrolling checklist.
 * @stability unstable
 * @since 0.0.1
 */
import { Checkbox } from "@envoyos/ui/checkbox"

import type { ToolOperation } from "../model/toolOperation.ts"

/**
 * Operations as checkboxes, for the owner who picks them one by one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActionList({ operations, names, required = [], value, change }: {
  operations: ReadonlyArray<ToolOperation>
  names: ReadonlyArray<string>
  required?: ReadonlyArray<string>
  value: ReadonlyArray<string>
  change: (operations: ReadonlyArray<string>) => void
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Single actions</legend>
      <div className="grid max-h-36 overflow-auto overscroll-contain rounded-lg border border-hairline p-1">
        {names.map((name) => (
          <label
            key={name}
            className="flex min-h-7 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1 text-xs hover:bg-hover"
          >
            <Checkbox
              disabled={required.includes(name)}
              checked={value.includes(name)}
              onCheckedChange={(checked) => change(checked ? [...value, name] : value.filter((item) => item !== name))}
            />
            <span className="min-w-0 flex-1 wrap-anywhere">
              {operations.find((item) => item.name === name)?.description || name}
            </span>
            {required.includes(name) && <span className="text-fg-muted">Needed</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
