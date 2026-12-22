import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import {
  Combobox,
  ComboboxChips,
  ComboboxContent,
  ComboboxField,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValueChips
} from "../../src/combobox.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const OPTIONS = [{ value: "alpha", label: "Alpha" }, { value: "beta", label: "Beta" }] as const

describe("Combobox", () => {
  it("names each chip's remove button after its chip", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <Combobox multiple defaultValue={["alpha", "beta"]}>
          <ComboboxField>
            <ComboboxChips>
              <ComboboxValueChips />
              <ComboboxInput aria-label="Reviewers" />
            </ComboboxChips>
          </ComboboxField>
          <ComboboxContent>
            <ComboboxList>
              {OPTIONS.map((option) => (
                <ComboboxItem key={option.value} value={option.value} label={option.label}>
                  {option.label}
                </ComboboxItem>
              ))}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      )
    )

    assert.isNotNull(page.getByRole("button", { name: "Remove Beta", exact: true }).query())
    assert.isNotNull(page.getByRole("button", { name: "Remove Alpha", exact: true }).query())
  })
})
