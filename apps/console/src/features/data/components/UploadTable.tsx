/**
 * Uploads and processing jobs as one table, shared by Uploads, Storage and an app's storage.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { whenPhrase } from "../../../lib/whenPhrase.ts"
import { activityName, activityTime, type Upload } from "../model/uploadActivity.ts"
import { FileMark } from "./FileMark.tsx"

/**
 * One row per upload, which opens it. A narrow table keeps the name and the status, with the size under the name.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UploadTable({ rows, app = true }: {
  rows: ReadonlyArray<Upload>
  /** Show which app each row belongs to. */
  app?: boolean
}) {
  const format = useFormat()
  const { href } = useScreen()

  return (
    <Table aria-label="Uploads" className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          {app && <TableHead className="hidden w-[20%] @min-2xl/table:table-cell">App</TableHead>}
          <TableHead className="w-32 @min-lg/table:w-44">Status</TableHead>
          <TableHead numeric className="hidden w-28 @min-lg/table:table-cell">Size</TableHead>
          <TableHead numeric className="hidden w-40 @min-lg/table:table-cell">Date</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const note = row.section === "Transfer"
            ? "Expires " + whenPhrase(row.expires, format)
            : row.attempts > 1
            ? row.attempts + " attempts"
            : undefined

          return (
            <TableRow key={row.id} className="relative">
              <TableCell className="py-1.5">
                <a
                  className="focus-ring flex min-w-0 items-center gap-3 rounded-sm after:absolute after:inset-0"
                  href={href("uploads", row.id)}
                >
                  <FileMark row={row} />
                  <span className="grid min-w-0">
                    <span className="truncate leading-5 font-medium">{activityName(row)}</span>
                    <span className="truncate text-xs leading-4 text-fg-muted @min-lg/table:hidden">
                      {format.bytes(row.bytes)}
                    </span>
                    {note && (
                      <span className="hidden truncate text-xs leading-4 text-fg-muted @min-lg/table:block">
                        {note}
                      </span>
                    )}
                  </span>
                </a>
              </TableCell>
              {app && (
                <TableCell className="hidden truncate @min-2xl/table:table-cell">
                  <AppLabel app={row.app} />
                </TableCell>
              )}
              <TableCell>
                <StatusValue name={row.state} />
              </TableCell>
              <TableCell numeric className="hidden @min-lg/table:table-cell">{format.bytes(row.bytes)}</TableCell>
              <TableCell numeric className="hidden text-fg-muted @min-lg/table:table-cell">
                {format.when(activityTime(row), Date.now())}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
