/**
 * Every search model the workspace still holds.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

import { StatusValue } from "../../../components/Status.tsx"
import { humanize } from "../../../lib/humanize.ts"

/**
 * One row per model with its provider, privacy level and progress. It starts closed, and shows nothing without models.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SearchModelTable({ models }: { models: ReadonlyArray<typeof SearchModel.Type> }) {
  const format = useFormat()
  if (!models.length) return null

  return (
    <Disclosure label="Models">
      <Table aria-label="Search models" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead>Model</TableHead>
            <TableHead className="w-28 @min-lg/table:w-32">Status</TableHead>
            <TableHead className="hidden w-32 @min-lg/table:table-cell">Privacy level</TableHead>
            <TableHead numeric className="hidden w-32 @min-xl/table:table-cell">Documents</TableHead>
            <TableHead numeric className="hidden w-40 @min-lg/table:table-cell">Since</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {models.map((model) => (
            <TableRow key={model.key}>
              <TableCell className="py-1.5">
                <span className="block truncate leading-5 font-medium">{model.model}</span>
                <code className="block truncate text-xs leading-4 text-fg-muted select-all" title={model.key}>
                  {model.key}
                </code>
              </TableCell>
              <TableCell>
                <StatusValue name={model.state === "building" && model.pending === 0 ? "Ready" : model.state} />
              </TableCell>
              <TableCell className="hidden text-fg-muted @min-lg/table:table-cell">{humanize(model.privacy)}</TableCell>
              <TableCell numeric className="hidden @min-xl/table:table-cell">{format.number(model.covered)}</TableCell>
              <TableCell numeric className="hidden text-fg-muted @min-lg/table:table-cell">
                {format.when(model.activated ?? model.created, Date.now())}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Disclosure>
  )
}
