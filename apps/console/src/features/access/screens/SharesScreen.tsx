/**
 * Items shared from apps, who can open each one and how to stop it.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { SettingsList } from "@envoyos/ui/settings-list"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { QueryState } from "../../../components/QueryState.tsx"
import { ActivityPanel } from "../../../components/RelatedActivity.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { auditAtom, sharesAtom } from "../atoms/access.ts"
import { StopSharingButton } from "../components/AccessActions.tsx"
import { shareList, shareRecord } from "../components/accessListings.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"
import { FactRow } from "../components/FactRow.tsx"
import type { Share } from "../model/access.ts"
import { contents, recipient, visits } from "../model/shares.ts"

function ShareActivity({ share }: { share: Share }) {
  const { href } = useScreen()
  const audit = auditAtom("")
  const result = useAtomValue(audit)
  const retry = useAtomRefresh(audit)
  const records = Option.getOrUndefined(AsyncResult.value(result))?.items ?? []

  return (
    <ActivityPanel
      page="audit"
      href={href}
      loading={AsyncResult.isInitial(result)}
      failed={AsyncResult.isFailure(result)}
      rows={records.filter((record) => record.target === share.id)}
      retry={retry}
      id="related-shares-audit"
    />
  )
}

const advice: Partial<Record<Share["status"], string>> = {
  Unavailable: "This link doesn’t work right now. Check the app, or stop sharing and share the item again.",
  "Limit reached": "Nobody new can open it. Stop sharing to close it for people who already have it open."
}

function ShareDetails({ share }: { share: Share }) {
  const format = useFormat()
  const rows = [
    ["App", share.app === "*" ? "All apps" : <AppLabel app={share.app} />],
    ["Shared with", recipient(share)],
    ["They see", contents(share)],
    ["They can", humanize(share.actions.join(", "))],
    ["Visits", share.limit === null ? visits(share) + ", no limit" : visits(share)],
    ["Shared", display("createdAt", share.createdAt, format)],
    share.revoked === null
      ? ["Ends", display("expires", share.expires, format)]
      : ["Stopped", display("revoked", share.revoked, format)]
  ] as const

  return (
    <div className="grid gap-6">
      {advice[share.status] && <p className="text-[13px] text-warning-fg">{advice[share.status]}</p>}
      <SettingsList>
        {rows.map(([label, value]) => (
          <FactRow key={label} label={label}>
            {value}
          </FactRow>
        ))}
      </SettingsList>
      <ShareActivity share={share} />
      <Disclosure label="Details">
        <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-xs [&_dt]:text-fg-muted">
          <dt>Share ID</dt>
          <dd>
            <Identifier value={share.id} />
          </dd>
          <dt>Item ID</dt>
          <dd>
            <Identifier value={share.resourceId} />
          </dd>
          {share.guest !== null && (
            <>
              <dt>Member ID</dt>
              <dd>
                <Identifier value={share.guest} />
              </dd>
            </>
          )}
          {share.publishedRevision !== null && (
            <>
              <dt>Version</dt>
              <dd className="font-mono">{share.publishedRevision}</dd>
            </>
          )}
          {share.maxFiles !== null && (
            <>
              <dt>Most files</dt>
              <dd>{format.number(share.maxFiles)}</dd>
            </>
          )}
          {share.maxBytes !== null && (
            <>
              <dt>Largest upload</dt>
              <dd>{format.bytes(share.maxBytes)}</dd>
            </>
          )}
        </dl>
      </Disclosure>
    </div>
  )
}

/**
 * Lists the shares and opens one as a page with its terms.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SharesScreen() {
  const { view } = useScreen()

  return (
    <QueryState atom={sharesAtom(view.before)} name="shares" pending={<AccessSkeleton />}>
      {(page) => {
        const selected = page.items.find(({ id }) => id === view.id)

        return (
          <ResourceList
            listing={shareList}
            record={shareRecord}
            rows={page.items}
            next={page.next}
            selected={selected}
            controls={selected && <StopSharingButton share={selected} />}
            inspector={selected && <ShareDetails share={selected} />}
          />
        )
      }}
    </QueryState>
  )
}
