import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { userEvent } from "vitest/browser"

import { Command, CommandInput, CommandItem, CommandList } from "../../src/command.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const highlighted = () => document.querySelector<HTMLElement>("[role=option][data-highlighted]")

describe("Command", () => {
  it("rings the keyboard highlight and not the pointer one", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <Command>
          <CommandInput aria-label="Search" />
          <CommandList>
            <CommandItem value="alpha">Alpha</CommandItem>
            <CommandItem value="beta">Beta</CommandItem>
            <CommandItem value="gamma">Gamma</CommandItem>
          </CommandList>
        </Command>
      )
    )
    await userEvent.click(document.querySelector<HTMLElement>("[aria-label=Search]")!)
    await userEvent.keyboard("{ArrowDown}")
    assert.notStrictEqual(getComputedStyle(highlighted()!).boxShadow, "none")

    await userEvent.hover(document.querySelectorAll<HTMLElement>("[role=option]")[2]!)
    assert.strictEqual(highlighted()?.textContent, "Gamma")
    assert.strictEqual(getComputedStyle(highlighted()!).boxShadow, "none")
  })
})
