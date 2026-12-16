/**
 * Restrict exported fields to the signed app namespace. Never return values in receipts.
 * @stability unstable
 * @since 0.0.1
 */
import type { Release } from "@envoyos/applications/Release"
import type { Review } from "@envoyos/protocol/Agent"
import { Effect, FileSystem } from "effect"

type Fields = typeof Review.Type["fields"]

/** @internal */
export const tidePublisher = "5231c5cce9cc022847ae2448d94aaa0d859cd3483178845fd51ebfcb0a0ac9b4"

/** @internal */
export function settingsFor(release: Release, publisher: string): Fields {
  if (release.manifest.settings) return release.manifest.settings
  if (release.manifest.id === "tide" && publisher === tidePublisher) {
    return [{
      key: "TIDE_EXTENSION_ORIGIN",
      kind: "extension-origin",
      label: "Browser extension origin",
      required: false
    }]
  }
  return []
}

function valid(field: Fields[number], value: string) {
  if (/[\r\n\0]/.test(value) || value.length > 4096) return false
  switch (field.kind) {
    case "boolean":
      return value === "true" || value === "false"
    case "url": {
      const url = URL.parse(value)
      return url?.protocol === "https:" && !url.username && !url.password
    }
    case "duration":
      return /^[1-9]\d{0,8}(ms|s|m|h|d)$/.test(value)
    case "number":
      return /^-?\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value))
    case "select":
      return field.choices?.includes(value)
    case "extension-origin":
      return /^chrome-extension:\/\/[a-p]{32}$/.test(value)
    default:
      return true
  }
}

/** @internal */
export const saved = Effect.fnUntraced(function*(dir?: string) {
  const fs = yield* FileSystem.FileSystem
  if (!dir || !(yield* fs.exists(dir + "/settings.env"))) return {}
  const lines = (yield* fs.readFileString(dir + "/settings.env")).split("\n").filter(Boolean)
  return Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]))
})

/** @internal */
export const environment = Effect.fnUntraced(
  function*(fields: Fields, previous: Record<string, string>, values: Readonly<Record<string, string>>) {
    if (Object.keys(values).some((key) => !fields.some((field) => field.key === key))) {
      return yield* Effect.fail("Unknown setting.")
    }
    const lines = []
    for (const field of fields) {
      const value = values[field.key] ?? previous[field.key] ?? ""
      if (!value && !field.required) continue
      if (
        !value || !valid(field, value) ||
        /^(?:NODE|LD|ENVOYOS|DATABASE|DOCKER|COMPOSE|BUN|NPM|DYLD|SSL|OPENSSL|HTTP|HTTPS|ALL|NO)_/.test(field.key)
      ) return yield* Effect.fail("Check the value for " + field.key + ".")
      lines.push(field.key + "=" + value + "\n")
    }
    return lines.join("")
  }
)
