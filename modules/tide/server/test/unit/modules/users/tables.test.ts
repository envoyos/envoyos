import { assert, describe, it } from "@effect/vitest"
import { getTableConfig, pgTable, text } from "drizzle-orm/pg-core"
import { userId, users } from "../../../../src/modules/users/tables.ts"

describe("userId", () => {
  it("a not-null user_id referencing users, deleted with them", () => {
    const notes = pgTable("notes", { userId: userId(), text: text("text") })

    const config = getTableConfig(notes)
    const [reference] = config.foreignKeys.map((key) => key.reference())

    assert.deepStrictEqual(
      {
        column: config.columns[0]?.name,
        notNull: config.columns[0]?.notNull,
        references: reference?.foreignTable === users,
        onDelete: config.foreignKeys[0]?.onDelete
      },
      { column: "user_id", notNull: true, references: true, onDelete: "cascade" }
    )
  })
})
