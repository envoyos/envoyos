import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { Field, FieldDescription, FieldLabel } from "../../src/field.tsx"
import { NumberInput } from "../../src/number-input.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const descriptionOf = (input: HTMLInputElement) =>
  (input.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent)

describe("NumberInput", () => {
  it("describes the input with its unit and the caller's description", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <>
          <p id="hint">Up to 50</p>
          <NumberInput aria-label="Seats" unit="seats" aria-describedby="hint" aria-invalid defaultValue={4} />
        </>
      )
    )
    const input = document.querySelector<HTMLInputElement>("input")!
    assert.deepStrictEqual(descriptionOf(input), ["Up to 50", "seats"])
    assert.strictEqual(input.getAttribute("aria-invalid"), "true")
  })

  it("keeps the Field's description beside the unit", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <Field>
          <FieldLabel>Seats</FieldLabel>
          <NumberInput unit="seats" defaultValue={4} />
          <FieldDescription>Up to 50</FieldDescription>
        </Field>
      )
    )
    const input = document.querySelector<HTMLInputElement>("input")!
    assert.includeMembers(descriptionOf(input), ["Up to 50", "seats"])
  })
})
