/**
 * What each app stores against its limit.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel, appName } from "@envoyos/react-host/AppLabel"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon, PencilIcon } from "@envoyos/ui/icons"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { StorageUse } from "../model/storageUse.ts"
import { StorageLimitDialog } from "./StorageLimitDialog.tsx"
import { UsageBar } from "./UsageBar.tsx"

/**
 * One row per app, largest first. The row opens the app's storage and its menu changes the limit.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageApps({ uses }: { uses: ReadonlyArray<StorageUse> }) {
  const format = useFormat()
  const { href } = useScreen()
  const [editing, edit] = useState<StorageUse>()

  return (
    <section className="grid min-w-0 gap-2.5">
      <h2 className="px-1 text-[13px] leading-5 font-medium text-ink">Apps</h2>
      <Table aria-label="Storage by app" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead>App</TableHead>
            <TableHead numeric className="hidden w-28 @min-2xl/table:table-cell">Files</TableHead>
            <TableHead numeric className="w-24 @min-lg/table:w-28">Used</TableHead>
            <TableHead numeric className="hidden w-28 @min-lg/table:table-cell">Limit</TableHead>
            <TableHead className="hidden w-[30%] @min-lg/table:table-cell">Full</TableHead>
            <TableHead className="w-14">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {uses.map((use) => {
            const { allocation } = use

            return (
              <TableRow key={allocation.id} className="relative">
                <TableCell className="truncate font-medium">
                  <a
                    className="focus-ring rounded-sm after:absolute after:inset-0"
                    href={href("storage", allocation.id)}
                  >
                    <AppLabel app={allocation.app} />
                  </a>
                </TableCell>
                <TableCell numeric className="hidden text-fg-muted @min-2xl/table:table-cell">
                  {format.number(allocation.objects)}
                </TableCell>
                <TableCell numeric className={use.nearlyFull ? "text-warning-fg" : undefined}>
                  {format.bytes(use.used)}
                </TableCell>
                <TableCell numeric className="hidden text-fg-muted @min-lg/table:table-cell">
                  {allocation.limit > 0 ? format.bytes(allocation.limit) : "No uploads"}
                </TableCell>
                <TableCell className="hidden @min-lg/table:table-cell">
                  <UsageBar use={use} />
                </TableCell>
                <TableCell className="relative z-1 ps-0 text-right">
                  <RowMenu label={appName(allocation.app)}>
                    <DropdownMenuItem icon={<PencilIcon />} onSelect={() => edit(use)}>Change limit…</DropdownMenuItem>
                    <DropdownMenuItem
                      icon={<ChevronRightIcon />}
                      render={<a href={href("storage", allocation.id)} />}
                    >
                      Open
                    </DropdownMenuItem>
                  </RowMenu>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {editing && (
        <StorageLimitDialog
          app={editing.allocation.id}
          name={appName(editing.allocation.app)}
          used={editing.used}
          limit={editing.allocation.limit}
          close={() => edit(undefined)}
        />
      )}
    </section>
  )
}
