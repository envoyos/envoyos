/**
 * The apps the owner can add: catalog releases, installed in one step where nothing needs an answer, and imported
 * signed releases.
 * @stability unstable
 * @since 0.0.1
 */
import type { CatalogApp, HostStatus, Request } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { useState } from "react"

import { humanize } from "../../../lib/humanize.ts"

type App = typeof CatalogApp.Type
type Offer = App & Required<Pick<App, "install">>

const offered = (app: App): app is Offer => app.install !== undefined

// The install button is the owner's approval, so the permissions it grants stand beside it.
function InstallOffer({ app, disabled, install, review }: {
  app: Offer
  disabled: boolean
  install: () => void
  review: () => void
}) {
  const permissions = [...app.install.required, ...app.install.optional]

  return (
    <section aria-label={app.name} className="grid min-w-0 gap-2 border-t border-hairline pt-3">
      <div>
        <h3 className="font-medium">{app.name}</h3>
        <p className="text-xs text-fg-muted">Version {app.version} from the verified catalog publisher</p>
      </div>
      <p>{app.description}</p>
      <p>
        <span className="block font-medium">Permissions it gets</span>
        {permissions.map(humanize).join(", ") || "None"}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={disabled} onClick={install}>Install {app.name}</Button>
        <Button variant="ghost" disabled={disabled} onClick={review}>Review {app.name} first</Button>
      </div>
    </section>
  )
}

/**
 * The host's catalog and the release import. `fail` shows why a chosen file could not be sent.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppCatalog({ host, send, disabled, fail }: {
  host: typeof HostStatus.Type
  send: (request: typeof Request.Type) => void
  disabled: boolean
  fail: (message: string) => void
}) {
  const [label, setLabel] = useState("")
  // An app this host already has, even a removed one, keeps its data and address. Changing it needs the full review.
  const known = (app: App) => host.managed.some((item) => item.slug === app.slug)
  const offers = host.catalog.filter(offered).filter((app) => !known(app))
  const others = host.catalog.filter((app) => !offered(app) || known(app))
  const recovering = (app: App) => !!host.restores?.some((row) => row.slug === app.slug && restoreActive(row.stage))
  const review = (source: string) => send({ action: "review", source, grants: [], label })

  return (
    <>
      {offers.map((app) => (
        <InstallOffer
          key={app.slug}
          app={app}
          disabled={disabled || recovering(app)}
          install={() => send({ action: "install", slug: app.slug, digest: app.install.digest, label })}
          review={() => review(app.slug)}
        />
      ))}
      <div className="flex flex-wrap items-end gap-3 border-t border-hairline pt-3">
        <label className="grid gap-1">
          Subdomain for the next install<Input
            placeholder="Use app name"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
        </label>
        {others.map((app) => (
          <Button key={app.slug} disabled={disabled || recovering(app)} onClick={() => review(app.slug)}>
            {app.refresh ? "Find signed " + app.name + " release" : "Review " + app.name + " " + app.version}
          </Button>
        ))}
        <label className="grid gap-1">
          Import signed release<Input
            className="max-w-64"
            type="file"
            accept=".json"
            disabled={disabled}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (!file) return
              if (file.size > 150000) return fail("Choose a signed release under 150 kB.")

              void file.text().then(review).catch(() => fail("Couldn’t read this release."))
            }}
          />
        </label>
      </div>
    </>
  )
}
