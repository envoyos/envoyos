/**
 * Restrict exported fields to the signed app namespace. Never return values in receipts.
 * @stability unstable
 * @since 0.0.1
 */
import { secretHex } from "@envoyos/crypto/Random"
import type { Review } from "@envoyos/protocol/Agent"
import { Effect, FileSystem } from "effect"

import { HostStateInvalid, HostUsage } from "./HostError.ts"

type Fields = typeof Review.Type["fields"]

/**
 * The publisher key of the official Tide releases.
 * @internal
 */
export const tidePublisher = "5231c5cce9cc022847ae2448d94aaa0d859cd3483178845fd51ebfcb0a0ac9b4"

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
      return value === "chrome-extension://" + field.extensionId
    default:
      return true
  }
}

/**
 * The settings saved in an app's directory.
 * @internal
 */
export const saved = Effect.fnUntraced(function*(dir?: string) {
  const fs = yield* FileSystem.FileSystem

  if (!dir) return {}
  const file = dir + "/settings.env"
  const unreadable = () => new HostStateInvalid({ message: "Cannot read the app settings.", file })
  if (!(yield* fs.exists(file).pipe(Effect.mapError(unreadable)))) return {}

  const lines = (yield* fs.readFileString(file).pipe(Effect.mapError(unreadable))).split("\n").filter(Boolean)

  return Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]))
})

/**
 * Validate new setting values against the declared fields and render the app's settings file.
 * @internal
 */
export const environment = Effect.fnUntraced(
  function*(fields: Fields, previous: Readonly<Record<string, string>>, values: Readonly<Record<string, string>>) {
    if (Object.keys(values).some((key) => !fields.some((field) => field.key === key))) {
      return yield* new HostUsage({ message: "Choose settings this app declares." })
    }

    const lines = []

    for (const field of fields) {
      if ((field.generated || field.kind === "extension-origin") && Object.hasOwn(values, field.key)) {
        return yield* new HostUsage({ message: "The host sets " + field.key + "." })
      }

      const value = values[field.key] ?? previous[field.key] ??
        (field.generated ? secretHex() : field.extensionId ? "chrome-extension://" + field.extensionId : "")

      if (!value && !field.required) continue

      if (
        !value || !valid(field, value) ||
        /^(?:NODE|LD|ENVOYOS|DATABASE|DOCKER|COMPOSE|BUN|NPM|DYLD|SSL|OPENSSL|HTTP|HTTPS|ALL|NO)_/.test(field.key)
      ) return yield* new HostUsage({ message: "Check the value for " + field.key + "." })

      lines.push(field.key + "=" + value + "\n")
    }

    return lines.join("")
  }
)
