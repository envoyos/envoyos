import { pgSchema } from "drizzle-orm/pg-core"

/**
 * Product tables share the application database and migration journal.
 * @stability unstable
 * @category database
 * @since 0.0.1
 */
export const tideSchema = pgSchema("tide")
