/**
 * App updates: what is new, one button for all of them, and the way back to an earlier version.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus } from "@envoyos/protocol/Agent"
import { type Candidate, updateAttempts } from "@envoyos/protocol/Updates"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { RefreshCwIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { applicationsAtom } from "../atoms/applications.ts"
import { type HostRequests, useHostRequests } from "../hooks/useHostRequests.ts"
import { useInstallReview } from "../hooks/useInstallReview.ts"
import { hostActionProgress, isHostAction } from "../model/hostActions.ts"
import { restoring } from "../model/installation.ts"
import { permissionLabel } from "../model/permissions.ts"
import { AppUpdatePolicy } from "./AppUpdatePolicy.tsx"
import { HostNotices } from "./HostNotices.tsx"
import { InstallReview, WaitingReview } from "./InstallReview.tsx"

type Host = typeof HostStatus.Type
type Updates = NonNullable<Host["updates"]>
type Item = typeof Candidate.Type

interface Props {
  readonly host: Host
  readonly requests: HostRequests
  readonly nameOf: (slug: string) => string
}

const labelOf = (origin: string) => new URL(origin).hostname.split(".")[0]

function stateOf(item: Item, { failures }: Updates) {
  if (item.blocked) return item.blocked.message

  const failure = failures.find((row) => row.digest === item.digest)
  if (!failure) return item.automatic ? "Installs on its own" : ""

  return failure.attempts >= updateAttempts
    ? "Failed " + failure.attempts + " times, so it waits for you. " + failure.message
    : "The last try failed. " + failure.message + " It tries again at the next update time."
}

function UpdateRow({ item, updates, host, requests, nameOf, only }: Props & {
  item: Item
  updates: Updates
  /** The one update that is ready, so its button installs it with no review. */
  only: boolean
}) {
  const app = host.managed.find((row) => row.id === item.id)
  const name = nameOf(item.slug)
  const state = stateOf(item, updates)
  const changes = [
    ...item.required.length ? ["New: " + item.required.map(permissionLabel).join(", ")] : [],
    ...item.removed.length ? ["No longer: " + item.removed.map(permissionLabel).join(", ")] : [],
    ...item.blocked && item.minimum
      ? ["Needs EnvoyOS " + item.minimum + (item.maximum ? " to " + item.maximum : " or later")]
      : []
  ]

  return (
    <SettingsRow
      icon={<AppMark app={item.slug} />}
      title={
        <>
          {name} <span className="font-normal text-fg-muted tabular-nums">{item.current} to {item.version}</span>
        </>
      }
      hint={
        <span className="grid gap-1 whitespace-pre-line wrap-anywhere">
          {item.notes && <span>{item.notes}</span>}
          {state && <span>{state}</span>}
          {changes.map((change) => <span key={change}>{change}</span>)}
        </span>
      }
    >
      {app && (
        <Button
          variant={only ? "primary" : "secondary"}
          aria-label={(item.blocked ? "Review " : "Update ") + name}
          disabled={requests.disabled || updates.scheduled || restoring(host, item.id)}
          onClick={() =>
            requests.send(
              only ? { action: "updates", approval: updates.approval, scheduled: false } : {
                action: "review",
                label: labelOf(app.origin),
                source: "update:" + item.digest,
                grants: item.grants
              }
            )}
        >
          {item.blocked ? "Review" : "Update"}
        </Button>
      )}
    </SettingsRow>
  )
}

function EarlierVersions({ host, requests, nameOf }: Props) {
  const apps = host.managed.flatMap((app) =>
    app.rollback && app.status === "active" ? [{ app, prior: app.rollback }] : []
  )
  if (!apps.length) return null

  return (
    <Disclosure label="Go back to an earlier version">
      <SettingsList description="Your data stays. If the earlier version can’t read it, the newer one comes back.">
        {apps.map(({ app, prior }) => (
          <SettingsRow
            key={app.id}
            icon={<AppMark app={app.slug} />}
            title={nameOf(app.slug)}
            hint={"Now " + app.version}
          >
            <Button
              variant="secondary"
              aria-label={"Go back to " + nameOf(app.slug) + " " + prior.version}
              disabled={requests.disabled || app.paused || restoring(host, app.id)}
              onClick={() =>
                requests.send({
                  action: "review",
                  source: "review:" + prior.digest,
                  grants: prior.grants,
                  label: labelOf(app.origin)
                })}
            >
              Go back to {prior.version}
            </Button>
          </SettingsRow>
        ))}
      </SettingsList>
    </Disclosure>
  )
}

function UpdateList({ updates, ...props }: Props & { updates: Updates }) {
  const format = useFormat()
  const { host, requests, nameOf } = props
  const { send, disabled, last } = requests
  const { policy, scheduled, items, approval } = updates

  // An update that needs a review installs from its own row.
  const ready = items.filter((item) => !item.blocked)
  const held = ready.some((item) => restoring(host, item.id))
  const time = format.clock(policy.hour * 60)
  const running = last?.phase === "running" ? last.request.action : undefined

  return (
    <>
      <SettingsList
        title="App updates"
        description={updates.at ? "Checked " + format.ago(updates.at, Date.now()) : "Not checked yet"}
        actions={
          <>
            <Button
              variant="secondary"
              loading={running === "scan"}
              disabled={disabled || scheduled}
              onClick={() => send({ action: "scan" })}
            >
              <RefreshCwIcon /> Check for app updates
            </Button>
            {!scheduled && ready.length > 1 && (
              <Button
                loading={running === "updates"}
                disabled={disabled || held}
                onClick={() => send({ action: "updates", approval, scheduled: false })}
              >
                Update all {ready.length}
              </Button>
            )}
          </>
        }
      >
        {items.length
          ? items.map((item) => (
            <UpdateRow
              key={item.id}
              item={item}
              updates={updates}
              only={ready.length === 1 && ready[0] === item}
              {...props}
            />
          ))
          : <SettingsRow title="Your apps are up to date" />}
      </SettingsList>
      {updates.errors.map((message) => <Alert key={message} announce tone="danger">{message}</Alert>)}
      {held && <Alert tone="warning">Finish bringing back the data of these apps before you update them.</Alert>}
      {scheduled ?
        (
          <Alert
            tone="info"
            action={
              <Button size="sm" variant="secondary" disabled={disabled} onClick={() => send({ action: "unschedule" })}>
                Cancel
              </Button>
            }
          >
            Updates install at {time}, {policy.zone.replaceAll("_", " ")} time.
          </Alert>
        ) :
        ready.length > 0 && (
          <p className="text-xs text-fg-muted">
            Each app closes for a moment while it updates.{" "}
            <Button
              variant="link"
              size="sm"
              disabled={disabled || held}
              onClick={() => send({ action: "updates", approval, scheduled: true })}
            >
              Wait until {time}
            </Button>
          </p>
        )}
      <Disclosure label="Automatic updates">
        <AppUpdatePolicy
          key={JSON.stringify(policy)}
          policy={policy}
          apps={host.managed.filter(({ status }) => status !== "removed")
            .map(({ slug }) => ({ slug, name: nameOf(slug) }))}
          send={send}
          disabled={disabled}
        />
      </Disclosure>
      <EarlierVersions {...props} />
    </>
  )
}

/**
 * The app updates of the server, with the reviews they need. A server without an app host shows nothing.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppUpdates() {
  const requests = useHostRequests()
  const review = useInstallReview(requests)
  const applications = Option.getOrUndefined(AsyncResult.value(useAtomValue(applicationsAtom)))
  const { host, last, failed } = requests
  if (host === null) return null

  const nameOf = (slug: string) => applications?.find((row) => row.installation?.slug === slug)?.name ?? humanize(slug)
  const progress = last?.phase === "running" && (last.message || (isHostAction(last.request.action)
    ? hostActionProgress[last.request.action]
    : ""))

  return (
    <PageColumn kind="panels" className="grid gap-3 pb-16">
      <HostNotices requests={requests} quiet={!!review.shown} />
      {review.waiting && <WaitingReview plan={review.waiting} open={review.open} />}
      {host?.updates && <UpdateList updates={host.updates} host={host} requests={requests} nameOf={nameOf} />}
      {host && !host.updates && (
        <SettingsList title="App updates">
          <SettingsRow title="The first check has not finished" hint="It runs shortly after the server starts." />
        </SettingsList>
      )}
      {!host && !failed && (
        <SettingsList title="App updates" aria-busy>
          <SettingsRow title={<SkeletonBox width={180} height={14} />} />
        </SettingsList>
      )}
      {progress && !review.shown && <p role="status" className="text-xs text-fg-muted">{progress}</p>}
      {host && review.shown && (
        <InstallReview plan={review.shown} host={host} requests={requests} close={review.close} />
      )}
    </PageColumn>
  )
}
