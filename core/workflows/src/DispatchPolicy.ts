/**
 * Admission policy shared by local runners and paired machines.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { desc, sql } from "drizzle-orm"

import { runs } from "./Schema.ts"

/**
 * Route new and restored checksum runs to paired machines. Only paired workers claim runs waiting for capacity.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const initialStatus = (job: string) => job === "image.checksum" ? "waiting_capacity" : "queued"

/**
 * Concurrent attempts one app can occupy in each execution pool.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const appCapacity = 3

/**
 * Gives each priority level a one-minute head start. Subtracting the due
 * instant preserves aging without recomputing a score as the clock advances.
 *
 * @stability unstable
 * @category ordering
 * @since 0.0.1
 */
export const dispatchOrder = [desc(sql`${runs.priority}::bigint * 60000 - ${runs.due}`), runs.id] as const
