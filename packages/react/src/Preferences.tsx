/**
 * Display preferences supplied by the enclosing application.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { createContext, use, useMemo } from "react"

type Value = typeof Schema.Json.Type
type Values = Readonly<Record<string, Value>>
type Store = { values: Values; set: (key: string, value: Value) => void }
/**
 * Provide a grant-specific preference store for the current subtree.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const PreferenceContext = createContext<Store | null>(null)

/**
 * Bind a text control to a display setting, with a default for missing values.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function usePreference(key: string, fallback: string, format: "text" | "list" | "json" = "text") {
  const store = use(PreferenceContext)
  if (!store) throw new Error("Missing Preferences provider")
  const { set, values } = store
  const update = useMemo(() => (value: string) => {
    if (format === "list") return set(key, value.split(",").filter(Boolean))
    if (format === "json") return set(key, value ? Schema.decodeSync(Schema.fromJsonString(Schema.Json))(value) : null)
    set(key, value)
  }, [key, set, format])
  const value = values[key]
  // JSON mode stringifies the stored document. Do it once per stored value, not on every render.
  const current = useMemo(() =>
    format === "list" ?
      Array.isArray(value) && value.every((item) => typeof item === "string") ? value.join(",") : fallback
      : format === "json" ?
      value == null ? fallback : JSON.stringify(value)
      : typeof value === "string"
      ? value
      : fallback, [value, format, fallback])

  return [current, update] as const
}
