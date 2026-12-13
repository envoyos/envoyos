import { Option, Schema } from "effect"
import { useMemo } from "react"
import { usePreference } from "./Preferences.tsx"

const decode = Schema.decodeOption(
  Schema.fromJsonString(Schema.Array(Schema.Struct({ id: Schema.String, desc: Schema.Boolean })))
)

/** Table preferences belong to the view, independent of pagination and selected rows.
 * @stability unstable
 */
export function useTablePreferences(view: string) {
  const [order, saveOrder] = usePreference("table." + view + ".sort", "", "json")
  const [hidden, saveHidden] = usePreference("table." + view + ".hidden", "", "json")
  return useMemo(() => ({
    sorting: Option.getOrUndefined(decode(order)),
    hidden: Option.getOrUndefined(Schema.decodeOption(Schema.fromJsonString(Schema.Array(Schema.String)))(hidden)),
    sort: (next: ReadonlyArray<{ id: string; desc: boolean }>) => saveOrder(JSON.stringify(next)),
    hide: (next: ReadonlyArray<string>) => saveHidden(JSON.stringify(next))
  }), [order, hidden, saveOrder, saveHidden])
}
