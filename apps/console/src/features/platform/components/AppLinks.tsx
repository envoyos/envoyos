/**
 * An installation's connections to other apps, both ways, with the owner's revoke, mode and confirm actions, and its
 * event subscriptions with their deliveries.
 * @stability unstable
 * @since 0.0.1
 */
import type { AppLink, AppLinks as Links } from "@envoyos/api/Installations"
import type { InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import type { StatusKind } from "@envoyos/ui/status"
import { Switch } from "@envoyos/ui/switch"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { appLinksAtom, changeAppLink, retryDelivery } from "../atoms/links.ts"

type Link = typeof AppLink.Type

const statuses: Record<Link["status"], readonly [label: string, kind: StatusKind]> = {
  granted: ["Allowed", "success"],
  pending: ["Pending", "waiting"],
  revoked: ["Revoked", "canceled"],
  blocked: ["Blocked", "failed"],
  unavailable: ["Unavailable", "neutral"]
}

const kinds: Record<Link["kind"], string> = {
  operation: "Run",
  events: "Receive events",
  search: "Search",
  references: "Show titles of items",
  files: "Receive files"
}

/**
 * What a link lets the caller do, in words: the operation's title, or the kind and the name it names.
 * @internal
 */
export function linkLabel(link: Pick<Link, "kind" | "name" | "version" | "title">) {
  if (link.kind === "references" || link.kind === "files") return kinds[link.kind]
  if (link.title) return link.title + " (v" + link.version + ")"

  return kinds[link.kind] + " " + link.name + (link.version ? " v" + link.version : "")
}

// A revoked link cannot be granted again from this page, so revoking asks first and names what stops.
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
        {link.caller.name} can no longer {linkLabel(link).toLowerCase()} from{" "}
        {link.provider.name}. To grant it again, reinstall {link.caller.name} or review an update.
      </p>
    </Confirm>
  )
}

function Row({ installation, link, side }: { installation: InstallationId; link: Link; side: "uses" | "provides" }) {
  const { notify } = useScreen()
  const format = useFormat()
  const write = useWrite(changeAppLink(installation))
  const [revoking, setRevoking] = useState(false)

  const [label, kind] = statuses[link.status]
  const other = side === "uses" ? link.provider.name : link.caller.name
  const live = link.status !== "revoked"
  const send = (change: Parameters<typeof write.submit>[0]["change"], done: string) =>
    void write.submit({ link: link.id, change }).then((exit) => {
      if (exit._tag === "Success") notify(done)
    })

  return (
    <li className="grid min-w-0 gap-2 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="mr-auto min-w-0 wrap-anywhere">
          <span className="block font-medium">{linkLabel(link)}</span>
          <span className="block text-xs text-fg-muted">
            {side === "uses" ? "From " + other : other + " uses this"}
            {link.risk === "write" ? ". Can change data" : link.risk === "read" ? ". Reads data" : ""}
          </span>
        </span>
        <StatusValue name={label} kind={kind} />
      </div>
      {link.purpose && <p className="text-xs text-fg-muted wrap-anywhere">{link.purpose}</p>}
      {link.status === "unavailable" && (
        <p className="text-xs text-fg-muted">
          {link.provider.installed
            ? link.provider.name + " is not running, or its publisher or contract changed."
            : link.provider.name + " is not installed."}
        </p>
      )}
      {link.status === "blocked" && (
        <p className="text-xs text-fg-muted">
          Calls between apps are turned off for {link.caller.name} or {link.provider.name}, or {link.caller.name}{" "}
          lost the permission this needs. Check Application access and Permissions in each app’s Settings tab.
        </p>
      )}
      {link.status === "pending" && !link.provider.installed && (
        <p className="text-xs text-fg-muted">Install {link.provider.name} to confirm this connection.</p>
      )}
      {live && (
        <div className="flex flex-wrap items-center gap-3">
          {link.kind === "operation" && (
            <label className="flex items-center gap-2 text-xs">
              <Switch
                aria-label={"Ask each time before " + other + " runs " + linkLabel(link)}
                checked={link.mode === "ask" || link.approval === "always"}
                disabled={write.pending || link.approval === "always"}
                onCheckedChange={(ask) =>
                  send(
                    { action: "mode", mode: ask ? "ask" : "allow", revision: link.revision },
                    ask ? "Connection asks each time" : "Connection allowed"
                  )}
              />
              {link.approval === "always" ? "Asks each time. The provider requires it." : "Ask each time"}
            </label>
          )}
          {link.status === "pending" && link.provider.installed && (
            <Button
              size="sm"
              disabled={write.pending}
              onClick={() => send({ action: "confirm", revision: link.revision }, "Connection confirmed")}
            >
              Confirm
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            disabled={write.pending}
            aria-label={"Revoke " + linkLabel(link) + (side === "uses" ? " from " : " for ") + other}
            onClick={() => setRevoking(true)}
          >
            Revoke
          </Button>
        </div>
      )}
      {revoking && (
        <RevokeLink
          installation={installation}
          link={link}
          done="Connection revoked"
          close={() => setRevoking(false)}
        />
      )}
      {!live && link.revokedAt !== null && (
        <p className="text-xs text-fg-muted">Revoked {format.when(link.revokedAt, Date.now())}</p>
      )}
      {write.message() && <p role="alert" className="text-xs text-danger-fg">{write.message()}</p>}
    </li>
  )
}

function FailedDelivery({ run, at }: { run: RunId; at: number }) {
  const { notify, href } = useScreen()
  const format = useFormat()
  const write = useWrite(retryDelivery(run))

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <a className="hover:underline" href={href("runs", run)}>Failed delivery</a>
      <span className="mr-auto text-fg-muted">{format.when(at, Date.now())}</span>
      <Button
        size="sm"
        variant="secondary"
        disabled={write.pending}
        onClick={() =>
          void write.submit().then((exit) => {
            if (exit._tag === "Success") notify("Delivery started again")
          })}
      >
        Retry
      </Button>
      {write.message() && <p role="alert" className="basis-full text-danger-fg">{write.message()}</p>}
    </li>
  )
}

function Subscription({ installation, link }: { installation: InstallationId; link: Link }) {
  const { notify } = useScreen()
  const format = useFormat()
  const write = useWrite(changeAppLink(installation))
  const [revoking, setRevoking] = useState(false)

  const paused = link.mode === "paused"
  const [label, kind] = link.status === "granted" && paused ? ["Paused", "waiting"] as const : statuses[link.status]
  const live = link.status !== "revoked"
  const delivered = link.deliveries?.delivered ?? 0
  const failed = link.deliveries?.failed ?? []
  const send = (change: Parameters<typeof write.submit>[0]["change"], done: string) =>
    void write.submit({ link: link.id, change }).then((exit) => {
      if (exit._tag === "Success") notify(done)
    })

  return (
    <li className="grid min-w-0 gap-2 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="mr-auto min-w-0 wrap-anywhere">
          <span className="block font-medium">{link.name} (v{link.version})</span>
          <span className="block text-xs text-fg-muted">
            From {link.provider.name}. {delivered === 1 ? "1 event delivered" : delivered + " events delivered"}
          </span>
        </span>
        <StatusValue name={label} kind={kind} />
      </div>
      {link.purpose && <p className="text-xs text-fg-muted wrap-anywhere">{link.purpose}</p>}
      {live && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs">
            <Switch
              aria-label={"Pause " + link.name + " from " + link.provider.name}
              checked={paused}
              disabled={write.pending || link.status === "pending"}
              onCheckedChange={(pause) =>
                send(
                  { action: "mode", mode: pause ? "paused" : "allow", revision: link.revision },
                  pause ? "Subscription paused" : "Subscription resumed"
                )}
            />
            Pause deliveries
          </label>
          <Button
            size="sm"
            variant="secondary"
            disabled={write.pending}
            aria-label={"Revoke " + link.name + " from " + link.provider.name}
            onClick={() => setRevoking(true)}
          >
            Revoke
          </Button>
        </div>
      )}
      {revoking && (
        <RevokeLink
          installation={installation}
          link={link}
          done="Subscription revoked"
          close={() => setRevoking(false)}
        />
      )}
      {!live && link.revokedAt !== null && (
        <p className="text-xs text-fg-muted">Revoked {format.when(link.revokedAt, Date.now())}</p>
      )}
      {failed.length > 0 && (
        <ul className="grid gap-1" aria-label={"Failed deliveries of " + link.name}>
          {failed.map((item) => <FailedDelivery key={item.run} run={item.run} at={item.at} />)}
        </ul>
      )}
      {write.message() && <p role="alert" className="text-xs text-danger-fg">{write.message()}</p>}
    </li>
  )
}

function Subscriptions({ installation, links }: { installation: InstallationId; links: ReadonlyArray<Link> }) {
  return (
    <section className="grid min-w-0 gap-2" aria-label="Subscriptions">
      <h3 className="font-medium">Subscriptions</h3>
      <p className="text-xs text-fg-muted">
        Events from other apps that this app receives. A paused subscription gets no deliveries until you resume it.
      </p>
      {links.length
        ? (
          <ul className="divide-y divide-hairline rounded-lg border border-hairline">
            {links.map((link) => <Subscription key={link.id} installation={installation} link={link} />)}
          </ul>
        )
        : (
          <p className="rounded-lg border border-hairline p-4 text-fg-muted">
            This app receives no events from other apps.
          </p>
        )}
    </section>
  )
}

function Group(
  { installation, links, side, title, empty }: {
    installation: InstallationId
    links: ReadonlyArray<Link>
    side: "uses" | "provides"
    title: string
    empty: string
  }
) {
  return (
    <section className="grid min-w-0 gap-2" aria-label={title}>
      <h3 className="font-medium">{title}</h3>
      {links.length
        ? (
          <ul className="divide-y divide-hairline rounded-lg border border-hairline">
            {links.map((link) => <Row key={link.id} installation={installation} link={link} side={side} />)}
          </ul>
        )
        : <p className="rounded-lg border border-hairline p-4 text-fg-muted">{empty}</p>}
    </section>
  )
}

function Connections({ installation, links }: { installation: InstallationId; links: typeof Links.Type }) {
  return (
    <div className="grid min-w-0 gap-5">
      <Group
        installation={installation}
        links={links.uses.filter((link) => link.kind !== "events")}
        side="uses"
        title="Uses other apps"
        empty="This app uses no other apps."
      />
      <Subscriptions installation={installation} links={links.uses.filter((link) => link.kind === "events")} />
      <Group
        installation={installation}
        links={links.provides}
        side="provides"
        title="Used by other apps"
        empty="No other app uses this app."
      />
    </div>
  )
}

/**
 * The "Connections to other apps" panel of one installation: what it uses from other apps, the events it subscribes
 * to and what other apps use from it. Revoking, switching to "Ask each time" or pausing takes effect on the next call
 * or delivery. Confirming a pending connection, switching back to "Allow" and resuming a subscription need a recent
 * sign-in. Each subscription shows its delivered count and the failed deliveries the owner can retry.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppLinks({ installation }: { installation: InstallationId }) {
  return (
    <section className="grid min-w-0 gap-3" aria-labelledby="app-links-title">
      <header>
        <h2 id="app-links-title" className="text-base font-medium">Connections to other apps</h2>
        <p className="text-xs text-fg-muted">
          You approve these when you install or update an app. Revoked connections stop the next call.
        </p>
      </header>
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
    </section>
  )
}
