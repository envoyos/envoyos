import { afterEach, assert, describe, it } from "@effect/vitest"
import type { Angle } from "@envoyos/tide-domain/ask/Angles"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"

import { AskThread, type AskTurnView } from "../../../../src/tide/ask/ask-thread.tsx"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Array<Root> = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

const ANGLES: ReadonlyArray<Angle> = [
  { id: "call_1:0", kind: "reply", text: "Same here.", why: "Agrees" },
  { id: "call_1:1", kind: "post", text: "Ship on Fridays.", why: "Your own take" }
]

const renderAngle = (angle: Angle) => <p className="h-20">{angle.text}</p>
const NOTHING = () => null

describe("AskThread", () => {
  it("streams text without moving the cards above", async () => {
    const host = document.body.appendChild(document.createElement("div"))
    host.style.width = "400px"
    const root = createRoot(host)
    roots.push(root)
    const turnWith = (text: string): ReadonlyArray<AskTurnView> => [
      { _tag: "You", id: "you", text: "Angles?" },
      {
        _tag: "Tide",
        id: "tide",
        blocks: [
          { _tag: "Angles", id: "angles:call_1", angles: ANGLES },
          { _tag: "Text", id: "tide:1", text }
        ],
        status: "streaming",
        error: null
      }
    ]
    const render = (text: string) =>
      act(async () =>
        root.render(
          <AskThread
            turns={turnWith(text)}
            renderAngle={renderAngle}
            renderProposal={NOTHING}
          />
        )
      )
    const places = () =>
      [...host.querySelectorAll("[data-slot=ask-angles] > div")].map((card) => card.getBoundingClientRect().top)

    await render("Two")
    const before = places()
    await render(`Two ways in, ${"and many more words that wrap onto further lines of the answer, ".repeat(6)}`)

    assert.deepStrictEqual(places(), before)
  })
})
