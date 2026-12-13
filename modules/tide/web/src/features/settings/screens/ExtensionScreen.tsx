import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { type AccountCaptureHealth, CaptureHealth } from "@envoyos/tide-domain/capture/CaptureHealth"
import { Rebuild } from "@envoyos/tide-domain/capture/Rebuild"
import { AccountId, RebuildId } from "@envoyos/tide-domain/Ids"
import type { Settings } from "@envoyos/tide-domain/settings/Settings"
import { Badge } from "@envoyos/tide-ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/tide-ui/select"
import { AccountAvatar } from "@envoyos/tide-ui/tide/account-avatar"
import { CopyField } from "@envoyos/tide-ui/tide/settings/copy-field"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { Link } from "@tanstack/react-router"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ArchiveIcon, TriangleAlertIcon } from "lucide-react"
import { type ReactNode, useCallback, useMemo } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { useNow } from "../../../hooks/useNow.ts"
import { apiOrigin } from "../../../lib/api/origins.ts"
import { appName } from "../../../lib/identity.ts"
import { captureHealthAtom, rebuildsAtom } from "../atoms/settings.ts"
import { CaptureDrift } from "../components/CaptureDrift.tsx"
import { Loaded } from "../components/Loaded.tsx"
import { RebuildRow } from "../components/RebuildRow.tsx"
import { useSettingsChange } from "../hooks/useSettingsChange.ts"
import { RETENTIONS, retentionWords } from "../model/captures.ts"
import { SAMPLE_SETTINGS } from "../model/sampleSettings.ts"
import { agoWords } from "../model/words.ts"

const RAW = <ArchiveIcon />
const BUILD = "pnpm --filter @envoyos/tide-extension build"
const DAY = 24 * 3_600_000
const WARNING = <TriangleAlertIcon />

const SAMPLE = new CaptureHealth({
  accounts: [1, 2].map((n) => ({
    accountId: AccountId.make(`account_01jf8zq3m27ab8c4d5e6f7g8h${n}`),
    lastCaptureAt: DateTime.makeUnsafe(0),
    captures: 12,
    failing: []
  })),
  failed: 0,
  unattributed: 0
})

const SAMPLE_REBUILDS: ReadonlyArray<Rebuild> = [1, 2].map((n) =>
  new Rebuild({
    id: RebuildId.make(`rebuild_01jf8zq3m27ab8c4d5e6f7g8h${n}`),
    dryRun: n === 2,
    status: "done",
    selection: { from: null, to: null, belowVersion: 2, statuses: [] },
    total: 120,
    done: 120,
    failed: 0,
    parserVersion: 2,
    report: null,
    error: null,
    startedAt: DateTime.makeUnsafe(0),
    finishedAt: DateTime.makeUnsafe(60_000)
  })
)

const LINK = "rounded-xs font-medium text-accent-700 underline-offset-4 focus-ring hover:underline dark:text-accent"

function Step({ n, title, children }: { readonly n: number; readonly title: string; readonly children: ReactNode }) {
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 py-3.5 not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]">
      <span
        aria-hidden="true"
        className="grid size-7 place-items-center rounded-full bg-accent-100 text-[13px] font-semibold text-accent-700 tabular dark:bg-accent/15 dark:text-accent"
      >
        {n}
      </span>
      <div className="grid min-w-0 gap-1.5">
        <h3 className="text-[14px] leading-7 font-medium text-fg">{title}</h3>
        <div className="grid gap-2 text-[13px] leading-[19px] text-fg-muted">{children}</div>
      </div>
    </li>
  )
}

/** The extension: how to load it unpacked and connect it, then how capture goes for each account. */
export function ExtensionScreen() {
  return (
    <>
      <SettingsSection
        title="Set up the extension"
        description="Read-only access to what you browse on X."
      >
        <ol>
          <Step n={1} title="Build it">
            <p>Run this from the repository root.</p>
            <CopyField value={BUILD} label="the build command" />
          </Step>
          <Step n={2} title="Load it unpacked">
            <p>
              Open <code className="font-mono text-fg">chrome://extensions</code>{" "}
              (or Helium's), turn on Developer mode, choose Load unpacked and pick{" "}
              <code className="font-mono text-fg">modules/tide/extension/dist</code>.
            </p>
          </Step>
          <Step n={3} title="Pair it">
            <p>
              <Link to="/settings/devices" className={LINK}>Pair the extension</Link> under Devices, then enter{" "}
              <code className="font-mono text-fg">{apiOrigin}</code> and the code in its popup.
            </p>
          </Step>
          <Step n={4} title="Browse X">
            <p>Captures arrive within a minute. Each account is checked as yours on its first one.</p>
          </Step>
        </ol>
      </SettingsSection>
      <SettingsSection
        title="Capture health"
        description="Last 7 days"
      >
        <Loaded atom={captureHealthAtom} sample={SAMPLE} what="capture health">{renderHealth}</Loaded>
      </SettingsSection>
      <SettingsSection
        title="Keeping captures"
        description={`Raw captures let ${appName} rebuild your history.`}
      >
        <Loaded atom={settingsAtom} sample={SAMPLE_SETTINGS} what="how long captures are kept">
          {renderRetention}
        </Loaded>
        <Loaded atom={rebuildsAtom} sample={SAMPLE_REBUILDS} what="rebuilds">{renderRebuilds}</Loaded>
      </SettingsSection>
    </>
  )
}

function renderRetention(saved: Settings) {
  return <RetentionRow saved={saved} />
}

function RetentionRow({ saved }: { readonly saved: Settings }) {
  const { change, settings } = useSettingsChange(saved)
  const pick = useCallback((value: string | null) => {
    if (value === null) return
    const days = value === "forever" ? null : Number(value)
    if (days !== settings.captureRetentionDays) void change({ captureRetentionDays: days })
  }, [change, settings.captureRetentionDays])
  return (
    <SettingsRow
      icon={RAW}
      title="Keep raw captures"
      description={settings.captureRetentionDays === null ?
        undefined :
        "Deleting raw captures keeps your existing history."}
    >
      <Select
        value={settings.captureRetentionDays === null ? "forever" : String(settings.captureRetentionDays)}
        onValueChange={pick}
      >
        <SelectTrigger size="sm" aria-label="Keep raw captures" className="w-[140px]">
          {retentionWords(settings.captureRetentionDays)}
        </SelectTrigger>
        <SelectContent>
          {RETENTIONS.map((each) => (
            <SelectItem key={each.label} value={each.days === null ? "forever" : String(each.days)}>
              {each.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingsRow>
  )
}

function renderRebuilds(rebuilds: ReadonlyArray<Rebuild>) {
  if (rebuilds.length === 0) {
    return (
      <p className="py-5 text-[14px] text-fg-muted">
        No rebuilds yet. After a parser fix, <code className="font-mono text-fg">reparse</code>{" "}
        reads stored captures again and shows its progress here.
      </p>
    )
  }
  return rebuilds.map((rebuild) => <RebuildRow key={rebuild.id} rebuild={rebuild} />)
}

function renderHealth(health: CaptureHealth) {
  return <HealthRows health={health} />
}

function HealthRows({ health }: { readonly health: CaptureHealth }) {
  const accounts = useAtomValue(accountsAtom)
  const now = useNow(60_000)
  const byId = useMemo(
    () => new Map((AsyncResult.isSuccess(accounts) ? accounts.value : []).map((account) => [account.id, account])),
    [accounts]
  )
  if (health.accounts.length === 0) {
    return (
      <p className="py-5 text-[14px] text-fg-muted">
        Your accounts show up here once the extension captures X signed in as them.
      </p>
    )
  }
  return (
    <>
      {health.accounts.map((each) => {
        const account = byId.get(each.accountId)
        return account === undefined
          ? null
          : <HealthRow key={each.accountId} account={account} health={each} now={now} />
      })}
      <CaptureDrift drift={health.drift} unknown={health.unknown} now={now} />
      {health.failed + health.unattributed + health.partial + health.quarantined === 0 ? null : (
        <SettingsRow
          icon={WARNING}
          title={`Batches ${appName} couldn't fully use`}
          description={[
            health.failed === 0 ? null : `${health.failed} couldn't be read at all yet; they're kept to read again`,
            health.partial === 0 ? null : `${health.partial} were read in part`,
            health.quarantined === 0 ?
              null :
              `${health.quarantined} held records ${appName} can't read yet, kept as they came`,
            health.unattributed === 0 ?
              null :
              `${health.unattributed} came from an X account you haven't added; add it to keep them`
          ].filter((part) => part !== null).join(". ") + "."}
        />
      )}
    </>
  )
}

function HealthRow({ account, health, now }: {
  readonly account: Account
  readonly health: AccountCaptureHealth
  readonly now: number
}) {
  const ref = useAccountRef(account)
  const avatar = useMemo(() => <AccountAvatar account={ref} size="md" />, [ref])
  const last = health.lastCaptureAt === null ? null : DateTime.toDateUtc(health.lastCaptureAt)
  const stale = last !== null && now - last.getTime() > DAY
  const description = last === null ?
    "Never captured. Open X signed in as this account with the extension on." :
    `Last capture ${agoWords(last, new Date(now))}, ${health.captures} ${
      health.captures === 1 ? "batch" : "batches"
    } this week.`

  return (
    <div className="not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]">
      <SettingsRow
        media={avatar}
        title={
          <>
            <span className="truncate">@{account.handle}</span>
            {last === null ?
              <Badge tone="neutral" size="sm">Waiting</Badge> :
              stale ?
              <Badge tone="paused" size="sm">Stale</Badge> :
              health.failing.length > 0 ?
              <Badge tone="paused" size="sm">Some failures</Badge> :
              <Badge tone="live" size="sm">Healthy</Badge>}
          </>
        }
        description={description}
        className="shadow-none!"
      />
      {health.failing.length === 0 ?
        null :
        (
          <ul
            className="mb-3.5 grid grid-cols-[minmax(0,1fr)] gap-3 border-s border-divider ps-4 sm:ms-12"
            aria-label={`Failures for @${account.handle}`}
          >
            {health.failing.map((operation) => (
              <li
                key={operation.operation}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 text-[13px] leading-[18px]"
              >
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <code className="font-mono font-medium text-fg [overflow-wrap:anywhere]">{operation.operation}</code>
                  <span className="text-fg-muted tabular">
                    {operation.failures} of {operation.responses} failed
                  </span>
                </span>
                {operation.firstFailure === null ?
                  null :
                  (
                    <span className="truncate font-mono text-[12px] text-fg-muted" title={operation.firstFailure}>
                      {operation.firstFailure}
                    </span>
                  )}
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}
