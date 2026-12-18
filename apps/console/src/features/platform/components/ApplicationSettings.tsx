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
    const set = configured.includes(field.key)

    if (field.generated) {
      return (
        <p key={field.key}>
          {field.label} · {set ? "Keep the existing secret" : "Generated at installation"}
        </p>
      )
    }

    if (field.kind === "extension-origin") {
      return (
        <div key={field.key} className="grid gap-1">
          <p>
            {field.label} · <code className="break-all">chrome-extension://{field.extensionId}</code>
          </p>
          {field.key === "TIDE_EXTENSION_ORIGIN" && (
            <p className="text-xs text-fg-muted">
              Unpack the verified extension.zip for this release. Use Load unpacked in chrome://extensions and check the
              ID. In Tide, open Settings, then Devices. Choose Pair the extension and enter your Tide address and
              one-time code in the extension popup.
            </p>
          )}
        </div>
      )
    }

    const options = field.kind === "boolean" ? ["true", "false"] : field.choices
    const placeholder = set ? "Leave blank to keep current value" : field.kind === "duration" ? "30s" : field.kind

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
                maxLength={4096}
                required={field.required && !set}
                placeholder={placeholder}
              />
            )}
        </label>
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
