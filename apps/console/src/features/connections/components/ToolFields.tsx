/**
 * Generate controls for scalar properties. Nested inputs remain editable as JSON.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Input } from "@envoyos/ui/input"
import { Option, Schema } from "effect"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { toolSchemaAtom } from "../atoms/tools.ts"

const readObject = Schema.decodeUnknownOption(Schema.JsonObject)

const jsonObject = (value: unknown) => Option.getOrUndefined(readObject(value))

/**
 * Inputs for the scalar properties of operation `name`, edited into `value`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolFields(
  { name, value, change }: { name: string; value: Schema.JsonObject; change: (value: Schema.JsonObject) => void }
) {
  const { operator } = useScreen()
  const result = useAtomValue(operator.toolPreview?.schema(name) ?? toolSchemaAtom(name))
  if (result._tag !== "Success") {
    return (
      <p role="status">{result._tag === "Failure" ? "Use JSON while the schema is unavailable." : "Loading fields…"}</p>
    )
  }
  const fields = jsonObject(jsonObject(result.value.input.schema)?.properties)
  return (
    <>
      {fields && (
        <div className="grid gap-2 @min-[540px]:grid-cols-2">
          {Object.entries(fields).map(([key, property]) => {
            const field = jsonObject(property)
            if (!field || !["integer", "number", "boolean", "string"].includes(String(field.type))) return null
            const set = (input: string) => {
              const next = { ...value }
              if (!input) delete next[key]
              else {
                next[key] = field.type === "boolean"
                  ? input === "true"
                  : field.type === "string"
                  ? input
                  : Number(input)
              }
              change(next)
            }
            const current = String(value[key] ?? "")
            if (field.type === "boolean") {
              return <Choice key={key} label={humanize(key)} options={["true", "false"]} value={current} change={set} />
            }
            return (
              <label key={key} className="grid gap-1">
                {humanize(key)}
                <Input
                  value={current}
                  type={field.type === "string" ? "text" : "number"}
                  onChange={(event) => set(event.target.value)}
                />
              </label>
            )
          })}
        </div>
      )}
      <details>
        <summary className="cursor-pointer">Input and output schemas</summary>
        <pre className="max-h-64 overflow-auto p-2 text-xs whitespace-pre-wrap wrap-anywhere">{JSON.stringify(result.value,null,2)}</pre>
      </details>
    </>
  )
}
