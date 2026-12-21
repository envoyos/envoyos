/**
 * Connections reads and writes in a preview registry.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import type { Atom } from "effect/reactivity"

import type { PreviewSource } from "../../../atoms/preview.ts"
import type { Change } from "../../../lib/recordActions.ts"

/**
 * Apply one connections action to the preview world, as the legacy preview fixtures expect it: the record fields in
 * `row` and its id in `params`. Then refresh the preview queries in `refresh`, because preview writes invalidate no
 * keys. Removed with the legacy fixtures in phase 13.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function previewChange(
  preview: PreviewSource,
  get: Atom.FnContext,
  action: Change["action"],
  row: Readonly<Record<string, unknown>>,
  refresh: ReadonlyArray<Atom.Atom<unknown>> = []
): Effect.Effect<unknown, unknown> {
  const id = typeof row.id === "string" ? row.id : ""

  return preview.write(action)({ row, params: { id }, key: "", value: "" }, get).pipe(
    Effect.tap(() =>
      Effect.sync(() => {
        for (const atom of refresh) get.refresh(atom)
      })
    )
  )
}

/**
 * Decode preview rows with a feature schema and keep the fixture's other fields, as a live response carries every
 * field the API returns.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const previewRows = <A extends object>(schema: Schema.Decoder<A>) => {
  const decode = Schema.decodeUnknownEffect(Schema.Array(schema))

  return (rows: ReadonlyArray<Readonly<Record<string, unknown>>>) =>
    decode(rows).pipe(
      Effect.map((decoded): ReadonlyArray<A> => decoded.map((row, index) => ({ ...rows[index], ...row })))
    )
}
