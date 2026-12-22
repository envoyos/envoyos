/**
 * The generated `web/src/preview/cast.ts`: the preview's scenarios and the records each one starts with.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/cast.ts`, the preview's scenarios.
 * @internal
 */
export const cast = `export const scenarios = { empty: "Fresh install", typical: "Typical notebook" } as const

export type Scenario = keyof typeof scenarios

export const isScenario = (value: string): value is Scenario => Object.hasOwn(scenarios, value)

// Records take ids from a serial, so a page, a link and a panel control name the same record after every reload.
export const recordId = (serial: number) => "00000000-0000-7000-8000-" + String(serial).padStart(12, "0")

// The shared list guests are granted in this preview.
export const sharedList = "family"

export interface Cast {
  readonly notes: ReadonlyArray<{
    readonly serial: number
    readonly workspace: string
    readonly title: string
    readonly content: string
  }>
  readonly shares: ReadonlyArray<
    { readonly serial: number; readonly note: number; readonly comments: ReadonlyArray<string> }
  >
}

export const castOf = (scenario: Scenario): Cast =>
  scenario === "empty" ? { notes: [], shares: [] } : {
    notes: [
      { serial: 1, workspace: "_private", title: "Groceries", content: "Oats, lemons, coffee beans." },
      { serial: 2, workspace: "_private", title: "Trip plan", content: "Train at 9:40. Pack the blue bag." },
      { serial: 3, workspace: "_private", title: "Book list", content: "" },
      { serial: 4, workspace: sharedList, title: "Chores", content: "Bins on Tuesday. Water the plants." },
      { serial: 5, workspace: sharedList, title: "Dinner ideas", content: "Soup, tacos, a big salad." }
    ],
    shares: [{ serial: 6, note: 2, comments: ["Can we leave at 10 instead?"] }]
  }
`
