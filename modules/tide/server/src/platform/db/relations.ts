import { defineRelations } from "drizzle-orm"
import * as schema from "./schema.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const relations = defineRelations(schema)
