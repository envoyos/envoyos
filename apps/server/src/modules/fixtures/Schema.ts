import { pgSchema, text, uuid, vector } from "drizzle-orm/pg-core"

export const alpha = pgSchema("alpha")
export const beta = pgSchema("beta")

const columns = () => ({
  id: uuid().primaryKey(),
  message: text().notNull(),
  embedding: vector({ dimensions: 3 })
})

export const alphaItems = alpha.table("items", columns())
export const betaItems = beta.table("items", columns())
