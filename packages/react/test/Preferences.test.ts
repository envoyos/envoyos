import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, type Result, type Schema } from "effect"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { PreferenceContext, usePreference } from "../src/Preferences.tsx"

it.effect("a JSON preference refuses text that is not JSON and keeps the stored value", () =>
  Effect.gen(function*() {
    const writes: Array<unknown> = []
    let update: ((value: string) => Result.Result<void, Schema.SchemaError>) | undefined
    function Field() {
      update = usePreference("table.files.sort", "", "json")[1]
      return null
    }
    const store = { values: {}, set: (_key: string, value: unknown) => writes.push(value) }

    renderToStaticMarkup(createElement(PreferenceContext, { value: store }, createElement(Field)))

    yield* Effect.fromResult(update!("{\"id\":")).pipe(expectFailure({ _tag: "SchemaError" }))
    assert.deepStrictEqual(writes, [])

    yield* Effect.fromResult(update!("[{\"id\":\"name\",\"desc\":true}]"))
    assert.deepStrictEqual(writes, [[{ id: "name", desc: true }]])
  }))
