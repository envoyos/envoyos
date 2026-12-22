import { afterEach, assert, describe, it } from "@effect/vitest"
import { act, createRef } from "react"

import { Field, FieldLabel } from "../../src/field.tsx"
import { Input } from "../../src/input.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("Field", () => {
  it("hands its element to a caller's ref", async () => {
    const ref = createRef<HTMLDivElement>()
    await act(async () =>
      mount(document.createElement("div")).render(
        <Field ref={ref}>
          <FieldLabel>Email</FieldLabel>
          <Input />
        </Field>
      )
    )
    assert.instanceOf(ref.current, HTMLDivElement)
    assert.isNotNull(ref.current?.querySelector("input"))
  })
})
