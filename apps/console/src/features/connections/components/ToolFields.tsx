/**
 * Inputs for a tool's plain fields. Nested values stay editable as JSON.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Field, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { NumberInput } from "@envoyos/ui/number-input"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Switch } from "@envoyos/ui/switch"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { ReactNode } from "react"

import { humanize } from "../../../lib/humanize.ts"
import { toolSchemaAtom } from "../atoms/tools.ts"

const readObject = Schema.decodeUnknownOption(Schema.JsonObject)

const jsonObject = (value: unknown) => Option.getOrUndefined(readObject(value))

const plain = new Set(["integer", "number", "boolean", "string"])

/**
 * One input for each plain property of operation `name`, edited into `value`. `children` renders the JSON view, and
 * hears whether the tool also takes nested values.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolFields({ name, value, change, children }: {
  name: string
  value: Schema.JsonObject
  change: (value: Schema.JsonObject) => void
  children: (nested: boolean) => ReactNode
}) {
  const result = useAtomValue(toolSchemaAtom(name))
  const refresh = useAtomRefresh(toolSchemaAtom(name))

  if (AsyncResult.isFailure(result)) {
    return (
      <>
        <div role="alert" className="flex flex-wrap items-center gap-2 text-fg-muted">
          Couldn’t load the fields.
          <Button type="button" size="sm" variant="secondary" onClick={refresh}>Try again</Button>
        </div>
        {children(true)}
      </>
    )
  }
  if (!AsyncResult.isSuccess(result)) {
    return (
      <div role="status" className="grid gap-1.5">
        <span className="sr-only">Loading fields</span>
        <SkeletonBox width={64} height={12} />
        <SkeletonBox width="100%" height={32} radius={8} />
      </div>
    )
  }

  const schema = jsonObject(result.value.input.schema)
  const required = Array.isArray(schema?.required) ? schema.required : []
  const properties = Object.entries(jsonObject(schema?.properties) ?? {}).map(([key, property]) =>
    [key, jsonObject(property)] as const
  )
  const fields = properties.filter(([, field]) => plain.has(String(field?.type)))

  function set(key: string, next: Schema.Json | undefined) {
    const { [key]: _, ...rest } = value
    change(next === undefined ? rest : { ...rest, [key]: next })
  }

  return (
    <>
      {fields.length > 0 && (
        <div className="grid gap-3 @min-[540px]:grid-cols-2">
          {fields.map(([key, field]) => {
            const current = value[key]
            const label = humanize(key)

            if (field?.type === "boolean") {
              return (
                <label key={key} className="flex min-h-8 cursor-pointer items-center justify-between gap-3">
                  {label}
                  <Switch checked={current === true} onCheckedChange={(checked) => set(key, checked)} />
                </label>
              )
            }
            if (field?.type === "integer" || field?.type === "number") {
              return (
                <div key={key} className="grid content-start gap-1.5">
                  <span aria-hidden="true">{label}</span>
                  <NumberInput
                    aria-label={label}
                    placeholder={required.includes(key) ? "" : "Optional"}
                    value={typeof current === "number" ? current : null}
                    onValueChange={(next) => set(key, next ?? undefined)}
                  />
                </div>
              )
            }

            return (
              <Field key={key}>
                <FieldLabel>{label}</FieldLabel>
                <Input
                  value={typeof current === "string" ? current : ""}
                  placeholder={required.includes(key) ? undefined : "Optional"}
                  onChange={(event) => set(key, event.target.value || undefined)}
                />
              </Field>
            )
          })}
        </div>
      )}
      {children(properties.length > fields.length)}
    </>
  )
}
