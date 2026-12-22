/**
 * How the data records show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import type { RecordView } from "../../../lib/listing.ts"

/**
 * An app's storage allocation, whose amounts are byte counts.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const storageRecord: RecordView<DisplayRecord> = {
  units: { reserved: "bytes", limit: "bytes", used: "bytes" }
}
