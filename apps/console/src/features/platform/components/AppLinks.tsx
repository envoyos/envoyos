/**
 * An installation's connections to other apps, both ways, with the owner's revoke, mode and confirm actions.
 * @stability unstable
 * @since 0.0.1
 */
import type { AppLink, AppLinks as Links } from "@envoyos/api/Installations"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import type { StatusKind } from "@envoyos/ui/status"
import { Switch } from "@envoyos/ui/switch"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { appLinksAtom, changeAppLink } from "../atoms/links.ts"

type Link = typeof AppLink.Type

const statuses: Record<Link["status"], readonly [label: string, kind: StatusKind]> = {
  granted: ["Allowed", "success"],
  pending: ["Pending", "waiting"],
  revoked: ["Revoked", "canceled"],
  unavailable: ["Unavailable", "neutral"]
}

const kinds: Record<Link["kind"], string> = {
  operation: "Run",
  events: "Receive events",
  search: "Search",
  references: "Show titles of items"
}

/**
 * What a link lets the caller do, in words: the operation's title, or the kind and the name it names.
 * @internal
 */
export function linkLabel(link: Pick<Link, "kind" | "name" | "version" | "title">) {
  if (link.kind === "references") return kinds.references
  if (link.title) return link.title + " (v" + link.version + ")"

  return kinds[link.kind] + " " + link.name + (link.version ? " v" + link.version : "")
}

function Row({ installation, link, side }: { installation: InstallationId; link: Link; side: "uses" | "provides" }) {
  const { notify } = useScreen()
  const format = useFormat()
  const write = useWrite(changeAppLink(installation))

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
            onClick={() => send({ action: "revoke", revision: link.revision }, "Connection revoked")}
          >
            Revoke
          </Button>
        </div>
      )}
      {!live && link.revokedAt !== null && (
        <p className="text-xs text-fg-muted">Revoked {format.when(link.revokedAt, Date.now())}</p>
      )}
      {write.failure && <p role="alert" className="text-xs text-danger-fg">{failureMessage(write.result)}</p>}
    </li>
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
        links={links.uses}
        side="uses"
        title="Uses other apps"
        empty="This app uses no other apps."
      />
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
 * The "Connections to other apps" panel of one installation: what it uses from other apps and what other apps use
 * from it. Revoking or switching to "Ask each time" takes effect on the next call. Confirming a pending connection
 * and switching back to "Allow" need a recent sign-in.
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
