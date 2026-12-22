/**
 * Who and what each scenario has, by stable id. Every slice reads the same cast, so counts agree across pages.
 */
export const scenarios = { empty: "Fresh install", typical: "Typical household" } as const

export type Scenario = keyof typeof scenarios

export interface Cast {
  readonly notes: ReadonlyArray<{ readonly id: string; readonly title: string }>
}

export const castOf = (scenario: Scenario): Cast =>
  scenario === "empty"
    ? { notes: [] }
    : { notes: [{ id: "note-1", title: "Groceries" }, { id: "note-2", title: "Trip plan" }] }
