/**
 * The apps the owner can add, one row each: what it does, what it can use and Install. Most install in one step; an
 * app that needs an answer opens its review.
 * @stability unstable
 * @since 0.0.1
 */
import type { CatalogApp, HostStatus } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { permissionSummary } from "@envoyos/react-host/Permissions"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { FileInput } from "@envoyos/ui/file-input"
import { Input } from "@envoyos/ui/input"
import { useState } from "react"

import type { HostRequests } from "../hooks/useHostRequests.ts"
import { InstallProgress } from "./InstallProgress.tsx"

type App = typeof CatalogApp.Type
type Host = typeof HostStatus.Type

// The host refuses a larger release.
const releaseBytes = 150_000

function CatalogRow({ app, host, requests, label }: { app: App; host: Host; requests: HostRequests; label: string }) {
  const { last, send, disabled } = requests
  const managed = host.managed.find((item) => item.slug === app.slug)
  const kept = managed?.status === "removed"
  const installed = managed && !kept ? managed : undefined
  const request = last?.request
  const mine = request?.action === "install"
    ? request.slug === app.slug
    : request?.action === "review" && request.source === app.slug
  const recovering = !!host.restores?.some((row) => row.slug === app.slug && restoreActive(row.stage))
  const summary = app.install ? permissionSummary([...app.install.required, ...app.install.optional]) : ""

  return (
    <section
      aria-label={app.name}
      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3"
    >
      <AppMark app={app.slug} large />
      <div className="grid min-w-0 gap-0.5">
        <h3 className="font-medium text-ink">{app.name}</h3>
        <p className="text-[13px] leading-5 text-pretty">{app.description}</p>
        <p className="text-xs text-fg-muted empty:hidden">
          {kept ? "You uninstalled it. Its data is still here." : summary}
        </p>
      </div>
      {installed ?
        (
          <a
            className={buttonVariants({ variant: "secondary" })}
            href={installed.origin}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={"Open " + app.name}
          >
            Open
          </a>
        ) :
        (
          <Button
            aria-label={(kept ? "Reinstall " : "Install ") + app.name}
            loading={mine && last?.phase === "running"}
            disabled={disabled || recovering}
            onClick={() =>
              // An app this host already knows keeps its data and address, so changing it needs the full review.
              app.install && !kept
                ? send({ action: "install", slug: app.slug, digest: app.install.digest, label })
                : send({ action: "review", source: app.slug, grants: [], label })}
          >
            {kept ? "Reinstall" : "Install"}
          </Button>
        )}
      {mine && last && last.phase !== "complete" && (
        <div className="col-span-full">
          {last.phase === "running"
            ? <InstallProgress name={app.name} message={last.message} />
            : <p role="alert" className="text-xs text-danger-fg">{last.message}</p>}
        </div>
      )}
    </section>
  )
}

/**
 * Every app in the catalog, then the address and the release file for the rare install that needs one. The rows stay
 * while the owner is here, so an app that finished installing offers Open in place.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppCatalog({ host, requests }: { host: Host; requests: HostRequests }) {
  const [label, setLabel] = useState("")
  const [problem, setProblem] = useState("")
  const [first] = useState(host.catalog)
  const apps = [...first, ...host.catalog.filter((app) => !first.some((item) => item.slug === app.slug))]
  const { last, send, disabled } = requests
  const importing = last?.request.action === "review" && last.request.source.startsWith("{") ? last : undefined

  return (
    <div className="grid min-w-0 gap-3">
      <div className="divide-y divide-divider">
        {apps.map((app) => (
          <CatalogRow
            key={app.slug}
            app={host.catalog.find((item) => item.slug === app.slug) ?? app}
            host={host}
            requests={requests}
            label={label}
          />
        ))}
        {!apps.length && <p className="py-3 text-fg-muted">You have every app in the catalog.</p>}
      </div>
      <Disclosure label="More options">
        <div className="grid gap-4 @min-[560px]:grid-cols-2">
          <Field>
            <FieldLabel>Address for the next app</FieldLabel>
            <Input
              placeholder="The app’s name"
              value={label}
              onChange={(event) => setLabel(event.currentTarget.value.trim().toLowerCase())}
            />
            <FieldDescription>{(label || "app") + "." + host.domain}</FieldDescription>
          </Field>
          <Field invalid={!!problem || importing?.phase === "failed"}>
            <FieldLabel>Install from a file</FieldLabel>
            <FileInput
              className="max-w-full"
              accept=".json"
              disabled={disabled}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                setProblem("")
                if (!file) return
                if (file.size > releaseBytes) return setProblem("Choose a signed release under 150 kB.")

                void file.text()
                  .then((source) => send({ action: "review", source: source.trim(), grants: [], label }))
                  .catch(() => setProblem("Couldn’t read this file. Choose it again."))
              }}
            />
            {problem || importing?.phase === "failed"
              ? <FieldError role="alert">{problem || importing?.message}</FieldError>
              : <FieldDescription>A signed release from an app’s publisher.</FieldDescription>}
          </Field>
        </div>
      </Disclosure>
    </div>
  )
}
