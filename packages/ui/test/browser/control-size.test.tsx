import { afterEach, assert, describe, it } from "@effect/vitest"
import { act, type ReactNode } from "react"

import { Button } from "../../src/button.tsx"
import { Input } from "../../src/input.tsx"
import { NativeSelect, NativeSelectOption } from "../../src/native-select.tsx"
import { NumberInput } from "../../src/number-input.tsx"
import { PasswordInput } from "../../src/password-input.tsx"
import { SegmentedControl, SegmentedControlItem } from "../../src/segmented-control.tsx"
import { Select, SelectTrigger } from "../../src/select.tsx"
import { Toggle } from "../../src/toggle.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

type Size = "sm" | "md" | "lg"

// Each control, and the element whose box is the control's height. Fields are a step taller than buttons.
const controls: ReadonlyArray<readonly [string, (size: Size) => ReactNode, string]> = [
  ["Button", (size) => <Button size={size}>Save</Button>, "button"],
  ["Input", (size) => <Input size={size} aria-label="Name" />, "input"],
  ["SelectTrigger", (size) => (
    <Select>
      <SelectTrigger size={size} aria-label="Region" />
    </Select>
  ), "button"],
  ["SegmentedControl", (size) => (
    <SegmentedControl size={size} defaultValue="day" aria-label="Range">
      <SegmentedControlItem value="day">Day</SegmentedControlItem>
    </SegmentedControl>
  ), ":scope > *"],
  ["Toggle", (size) => <Toggle size={size} aria-label="Bold">B</Toggle>, "button"],
  ["NativeSelect", (size) => (
    <NativeSelect size={size} aria-label="Region">
      <NativeSelectOption value="eu">Europe</NativeSelectOption>
    </NativeSelect>
  ), "select"],
  ["NumberInput", (size) => <NumberInput size={size} aria-label="Seats" />, ":has(> input)"],
  ["PasswordInput", (size) => <PasswordInput size={size} aria-label="Password" />, ":has(> input)"]
]

const heights = {
  button: { sm: 24, md: 28, lg: 32 },
  field: { sm: 24, md: 32, lg: 40 }
} as const
const buttons = ["Button", "SegmentedControl", "Toggle"]

describe("control sizes", () => {
  for (const [name, render, selector] of controls) {
    const expected = heights[buttons.includes(name) ? "button" : "field"]
    for (const size of ["sm", "md", "lg"] as const) {
      it(`${name} ${size} is ${expected[size]}px tall`, async () => {
        const host = document.createElement("div")
        await act(async () => mount(host).render(render(size)))
        const element = host.querySelector(selector)
        assert.isNotNull(element)
        assert.strictEqual(element!.getBoundingClientRect().height, expected[size])
      })
    }
  }
})
