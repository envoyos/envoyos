/**
 * An installation's connections to other apps, both ways, with the owner's revoke, mode and confirm actions, and the
 * updates it hears from other apps with their deliveries.
 * @stability unstable
 * @since 0.0.1
 */
import type { AppLink, AppLinks as Links } from "@envoyos/api/Installations"
import { AppMark } from "@envoyos/react-host/AppLabel"
import type { InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Skeleton } from "@envoyos/ui/skeleton"
import type { StatusKind } from "@envoyos/ui/status"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { humanize } from "../../../lib/humanize.ts"
import { whenPhrase } from "../../../lib/whenPhrase.ts"
import { appLinksAtom, changeAppLink, retryDelivery } from "../atoms/links.ts"
import { linkPhrase, linkTerms } from "../model/links.ts"

type Link = typeof AppLink.Type
type Side = "uses" | "provides"

const statuses: Record<Link["status"], readonly [label: string, kind: StatusKind]> = {
  granted: ["Allowed", "success"],
  pending: ["Waiting for you", "waiting"],
  revoked: ["Revoked", "canceled"],
  blocked: ["Blocked", "failed"],
  unavailable: ["Unavailable", "neutral"]
}

function statusOf({ status, mode, provider }: Link): readonly [label: string, kind: StatusKind] {
  if (status === "granted" && mode === "paused") return ["Paused", "paused"]
  if (status === "granted" && mode === "ask") return ["Asks you", "success"]
  if (status === "pending" && !provider.installed) return ["Not installed", "neutral"]

  return statuses[status]
}

// Core knows only the slug of an app that is not installed.
const appName = ({ name, installed }: Link["provider"]) => installed ? name : humanize(name)

// Why a connection does not work, and what to do about it.
function problemOf({ status, provider, caller }: Link) {
  if (status === "unavailable") {
    return provider.installed
      ? provider.name + " is not running, or it changed since you allowed this."
      : appName(provider) + " is not installed."
  }
  if (status === "blocked") {
    return "“Work with other apps” is off for " + caller.name + " or " + provider.name + ". Turn it on in Settings."
  }
  if (status === "pending" && !provider.installed) return "Works once you install " + appName(provider) + "."
}

function RevokeLink({ installation, link, done, close }: {
  installation: InstallationId
  link: Link
  done: string
  close: () => void
}) {
  const { notify } = useScreen()
  const write = useWrite(changeAppLink(installation))

  return (
    <Confirm
      title="Revoke this connection?"
      action="Revoke"
      danger
      pending={write.pending}
      failure={write.message()}
      onCancel={close}
      onConfirm={() =>
        void write.submit({ link: link.id, change: { action: "revoke", revision: link.revision } }).then((exit) => {
          if (exit._tag !== "Success") return

          close()
          notify(done)
        })}
    >
      <p>
        {link.caller.name} can no longer do this:{" "}
        {linkPhrase(link, appName(link.provider))}. To allow it again, reinstall {link.caller.name}{" "}
        or install its next update.
      </p>
    </Confirm>
  )
}

function FailedDelivery({ run, at }: { run: RunId; at: number }) {
  const { notify, href } = useScreen()
  const format = useFormat()
  const write = useWrite(retryDelivery(run))

  return (
    <span className="flex flex-wrap items-center gap-x-1.5">
      <a className="text-warning-fg hover:underline" href={href("runs", run)}>
        An update failed {format.ago(at, Date.now())}
      </a>
      <Button
        size="sm"
        variant="link"
        disabled={write.pending}
        onClick={() =>
          void write.submit().then((exit) => {
            if (exit._tag === "Success") notify("Trying the update again")
          })}
      >
        Try again
      </Button>
      {write.message() && <span role="alert" className="basis-full text-danger-fg">{write.message()}</span>}
    </span>
  )
}

function LinkRow({ installation, link, side }: { installation: InstallationId; link: Link; side: Side }) {
  const { notify } = useScreen()
  const format = useFormat()
  const write = useWrite(changeAppLink(installation))
  const [revoking, setRevoking] = useState(false)

  const [label, kind] = statusOf(link)
  const events = link.kind === "events"
  const other = side === "uses" ? link.provider : link.caller
  const title = side === "uses" ? linkPhrase(link, appName(link.provider)) : link.caller.name
  const live = link.status !== "revoked"
  const failed = link.deliveries?.failed ?? []
  const delivered = link.deliveries?.delivered ?? 0
  const send = (change: Parameters<typeof write.submit>[0]["change"], done: string) =>
    void write.submit({ link: link.id, change }).then((exit) => {
      if (exit._tag === "Success") notify(done)
    })
  const setMode = (mode: Link["mode"], done: string) => send({ action: "mode", mode, revision: link.revision }, done)
  const details = [
    side === "provides" ? linkPhrase(link, appName(link.provider)) : "",
    link.purpose,
    linkTerms(link),
    events && delivered > 0 ? delivered + (delivered === 1 ? " update received" : " updates received") : "",
    !live && link.revokedAt !== null ? "Revoked " + whenPhrase(link.revokedAt, format) : ""
  ].filter(Boolean).join(". ")

  return (
    <SettingsRow
      role="listitem"
      className="[&>:first-child]:basis-64"
      icon={<AppMark app={other.slug ?? ""} />}
      title={title}
      hint={
        <>
          {details}
          {problemOf(link) && <span className="block text-warning-fg">{problemOf(link)}</span>}
          {write.message() && <span role="alert" className="block text-danger-fg">{write.message()}</span>}
          {failed.map((item) => <FailedDelivery key={item.run} run={item.run} at={item.at} />)}
        </>
      }
    >
      <StatusValue name={label} kind={kind} />
      {link.status === "pending" && link.provider.installed && (
        <Button
          size="sm"
          disabled={write.pending}
          aria-label={"Allow " + title}
          onClick={() => send({ action: "confirm", revision: link.revision }, "Connection allowed")}
        >
          Allow
        </Button>
      )}
      {live && (
        <RowMenu label={title}>
          {link.kind === "operation" && link.approval !== "always" && (
            link.mode === "ask"
              ? (
                <DropdownMenuItem disabled={write.pending} onSelect={() => setMode("allow", "Connection allowed")}>
                  Stop asking each time
                </DropdownMenuItem>
              )
              : (
                <DropdownMenuItem disabled={write.pending} onSelect={() => setMode("ask", "It asks you each time")}>
                  Ask me each time
                </DropdownMenuItem>
              )
          )}
          {events && link.status !== "pending" && (
            link.mode === "paused"
              ? (
                <DropdownMenuItem disabled={write.pending} onSelect={() => setMode("allow", "Updates resumed")}>
                  Resume updates
                </DropdownMenuItem>
              )
              : (
                <DropdownMenuItem disabled={write.pending} onSelect={() => setMode("paused", "Updates paused")}>
                  Pause updates
                </DropdownMenuItem>
              )
          )}
          <DropdownMenuItem destructive disabled={write.pending} onSelect={() => setRevoking(true)}>
            Revoke
          </DropdownMenuItem>
        </RowMenu>
      )}
      {revoking && (
        <RevokeLink
          installation={installation}
          link={link}
          done="Connection revoked"
          close={() => setRevoking(false)}
        />
      )}
    </SettingsRow>
  )
}

function LinkGroup({ installation, links, side, title, empty }: {
  installation: InstallationId
  links: ReadonlyArray<Link>
  side: Side
  title: string
  empty: string
}) {
  return (
    <SettingsList title={title} aria-label={title}>
      {links.length
        ? (
          <div role="list" className="divide-y divide-divider">
            {links.map((link) => <LinkRow key={link.id} installation={installation} link={link} side={side} />)}
          </div>
        )
        : <p className="p-4 text-[13px] text-fg-muted">{empty}</p>}
    </SettingsList>
  )
}

function Connections({ installation, links }: { installation: InstallationId; links: typeof Links.Type }) {
  return (
    <div className="mx-auto grid w-full max-w-[760px] min-w-0 gap-6 pt-1">
      <LinkGroup
        installation={installation}
        links={links.uses}
        side="uses"
        title="Uses other apps"
        empty="This app uses no other apps."
      />
      <LinkGroup
        installation={installation}
        links={links.provides}
        side="provides"
        title="Used by other apps"
        empty="No other app uses this one."
      />
    </div>
  )
}

/**
 * What one installation uses from other apps and what they use from it. Revoking, asking each time and pausing take
 * effect on the next call or delivery. Allowing a waiting connection, no longer asking and resuming updates need a
 * recent sign-in.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppLinks({ installation }: { installation: InstallationId }) {
  return (
    <QueryState
      atom={appLinksAtom(installation)}
      name="connections"
      pending={
        <Skeleton loading label="Loading connections">
          <Connections installation={installation} links={{ uses: [], provides: [] }} />
        </Skeleton>
      }
    >
      {(links) => <Connections installation={installation} links={links} />}
    </QueryState>
  )
}
