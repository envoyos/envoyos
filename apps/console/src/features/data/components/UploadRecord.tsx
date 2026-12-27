/**
 * One upload or processing job.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"

import { RecordProperties } from "../../../components/RecordProperties.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { RecordView } from "../../../lib/listing.ts"
import { activityName, type Upload } from "../model/uploadActivity.ts"
import { FileMark } from "./FileMark.tsx"

/**
 * How the record view frames an upload. `UploadRecord` shows its fields.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const uploadRecord: RecordView<Upload> = {
  name: activityName,
  Mark: FileMark,
  properties: false
}

/**
 * The fields worth reading first, then the ones that help find a fault.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UploadRecord({ row }: { row: Upload }) {
  const { href } = useScreen()
  const transfer = row.section === "Transfer"

  return (
    <>
      <RecordProperties
        row={row}
        href={href}
        trace=""
        shown={transfer ? ["app", "bytes", "created", "expires"] : ["app", "bytes", "updated", "attempts"]}
      />
      <Disclosure label="More details">
        <RecordProperties
          compact
          row={transfer ? { id: row.id } : { id: row.id, engine: row.implementation, version: row.version }}
          href={href}
          trace=""
          shown={["engine", "version", "id"]}
        />
      </Disclosure>
    </>
  )
}
