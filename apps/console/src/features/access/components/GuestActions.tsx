import { Checkbox } from "@envoyos/ui/checkbox"

/** @internal */
export function GuestActions({ available, selected, update }: {
  available: ReadonlyArray<string>
  selected: ReadonlyArray<string>
  update: (values: ReadonlyArray<string>) => void
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1">Permissions</legend>
      {available.map((action) => (
        <label key={action} className="flex! min-w-0 items-center gap-2 font-mono text-xs wrap-anywhere">
          <Checkbox
            checked={selected.includes(action)}
            onCheckedChange={(checked) =>
              update(checked ? [...selected, action] : selected.filter((item) => item !== action))}
          />
          {action}
        </label>
      ))}
      {!selected.some((action) => /\.(read|list)$/.test(action)) && (
        <p role="alert" className="text-xs text-danger">Keep at least one read or list permission.</p>
      )}
    </fieldset>
  )
}
