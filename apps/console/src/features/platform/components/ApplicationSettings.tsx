/**
 * Collect publisher-declared settings without sending stored values back to the browser.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed } from "@envoyos/protocol/Agent"
import { Input } from "@envoyos/ui/input"

type Fields = typeof Managed.Type["fields"]

/** @internal */
export function Settings({ fields, configured }: { fields: Fields; configured: ReadonlyArray<string> }) {
  return fields.map((field) => {
    const options = field.kind === "boolean" ? ["true", "false"] : field.choices
    const set = configured.includes(field.key)
    const placeholder = set
      ? "Leave blank to keep current value"
      : field.kind === "extension-origin"
      ? "chrome-extension://…"
      : field.kind === "duration"
      ? "30s"
      : field.kind
    return (
      <div className="grid gap-1" key={field.key}>
        <label className="grid gap-1">
          {field.label}
          {field.required ? " (required)" : ""}
          {options ?
            (
              <select className="rounded border p-2" name={field.key} required={field.required && !set}>
                <option value="">{placeholder}</option>
                {options.map((choice) => <option key={choice}>{choice}</option>)}
              </select>
            ) :
            (
              <Input
                name={field.key}
                type={field.kind === "secret" ? "password" : field.kind === "url" ? "url" : "text"}
                autoComplete="off"
                pattern={field.kind === "extension-origin" ? "chrome-extension://[a-p]{32}" : undefined}
                title={field.kind === "extension-origin"
                  ? "Enter chrome-extension:// followed by the 32-letter extension ID"
                  : undefined}
                maxLength={4096}
                required={field.required && !set}
                placeholder={placeholder}
              />
            )}
        </label>
        {field.kind === "extension-origin" && (
          <p className="text-xs text-fg-muted">
            Find the ID in chrome://extensions. Paste chrome-extension:// followed by that ID.
            {!field.required && !set && " Skip this to leave browser pairing off. You can add it later in Settings."}
          </p>
        )}
        {set && !field.required && (
          <label>
            <input type="checkbox" name={"clear." + field.key} /> Clear saved value
          </label>
        )}
      </div>
    )
  })
}

/** @internal */
export function settings(form: FormData, fields: Fields) {
  const values: Record<string, string> = {}
  for (const { key } of fields) {
    const value = form.get(key)
    if (form.has("clear." + key)) values[key] = ""
    else if (typeof value === "string" && value) values[key] = value
  }
  return values
}
