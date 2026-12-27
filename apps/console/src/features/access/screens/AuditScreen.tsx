/**
 * The identity audit log, newest first.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { SettingsList } from "@envoyos/ui/settings-list"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { auditAtom } from "../atoms/access.ts"
import { auditList, auditRecord } from "../components/accessListings.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"
import { FactRow } from "../components/FactRow.tsx"
import type { AuditRecord } from "../model/access.ts"

function AuditDetails({ record }: { record: AuditRecord }) {
  const format = useFormat()
  const { href } = useScreen()
  const rows = [
    ["Time", format.dateTime(record.at, { seconds: true })],
    ["Item", record.resourceName],
    ["Shared with", record.audience && humanize(record.audience)],
    ["They can", record.actions && humanize(record.actions.join(", "))],
    ["Sharing ends", record.grantExpires && display("expires", record.grantExpires, format)]
  ] as const
  const ids = [
    ["By", record.actor],
    ["Target", record.target],
    ["Item ID", record.resourceId]
  ] as const

  return (
    <div className="grid gap-6">
      <SettingsList>
        {rows.map(([label, value]) =>
          value ?
            (
              <FactRow key={label} label={label}>
                {value}
              </FactRow>
            ) :
            null
        )}
      </SettingsList>
      <Disclosure label="Details">
        <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-xs [&_dt]:text-fg-muted">
          <dt>Recorded as</dt>
          <dd className="font-mono">{record.action}</dd>
          {ids.map(([label, id]) =>
            id && (
              <div key={label} className="contents">
                <dt>{label}</dt>
                <dd>
                  <Identifier value={id} />
                </dd>
              </div>
            )
          )}
          <dt>Trace</dt>
          <dd>
            <Identifier value={record.trace} href={href("traces", record.trace)} />
          </dd>
        </dl>
      </Disclosure>
    </div>
  )
}

/**
 * Lists audit records and opens one as a page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AuditScreen() {
  const { view } = useScreen()

  return (
    <QueryState atom={auditAtom(view.before)} name="audit log" pending={<AccessSkeleton />}>
      {(page) => {
        const selected = page.items.find(({ id }) => id === view.id)

        return (
          <ResourceList
            listing={auditList}
            record={auditRecord}
            rows={page.items}
            next={page.next}
            selected={selected}
            inspector={selected && <AuditDetails record={selected} />}
          />
        )
      }}
    </QueryState>
  )
}
