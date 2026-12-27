/**
 * Apps the owner can add with one press, and the ones already installed.
 * @stability unstable
 * @since 0.0.1
 */
import type { SetupApp, SetupState } from "@envoyos/protocol/Setup"
import { Button } from "@envoyos/ui/button"
import { CircleCheckIcon, PackageIcon } from "@envoyos/ui/icons"
import { InfoTip } from "@envoyos/ui/info-tip"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Exit } from "effect"
import { useState } from "react"

import { AppArtwork } from "../AppArtwork.tsx"
import { permissionsOf } from "../Permissions.ts"
import { installApp, setupAppsAtom } from "./SetupAtoms.ts"
import { useRepeatedRead, useSetupWrite } from "./SetupRequests.ts"
import { StepBody, stepList } from "./StepParts.tsx"

type App = typeof SetupApp.Type
type Request = { readonly id: string; readonly slug: string }

const phaseOf = (app: App, request: Request | undefined) => {
  const { install } = app
  if (app.origin !== null || install?.phase === "complete") return "installed"
  // The host takes a moment to pick up a new request, and until then it still reports the one before.
  if (request?.slug === app.slug && install?.id !== request.id) return "running"

  if (install?.phase === "running") return "running"

  // An app that asks for more than one press can grant is reviewed in Console.
  return app.digest === undefined ? "review" : "open"
}

function AppRow({ app, phase, busy, refusal, onInstall }: {
  readonly app: App
  readonly phase: ReturnType<typeof phaseOf>
  readonly busy: boolean
  readonly refusal: string | undefined
  readonly onInstall: () => void
}) {
  const failure = refusal ?? (phase === "open" && app.install?.phase === "failed" ? app.install.message : undefined)
  const progress = { running: app.install?.message ?? "Starting", review: "Install it from Apps in Console." }

  return (
    <SettingsRow
      className="py-3"
      title={
        <span className="flex min-w-0 items-center gap-3">
          <span className="block size-9 shrink-0">
            <AppArtwork id={app.slug} name={app.name} />
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="flex items-center gap-1">
              {app.name}
              {app.permissions.length > 0 && phase !== "installed" && (
                <InfoTip label={"What " + app.name + " can do"}>
                  <ul className="grid gap-1">
                    {permissionsOf(app.permissions).map(({ label }) => <li key={label}>{label}</li>)}
                  </ul>
                </InfoTip>
              )}
            </span>
            <span
              role="status"
              className={"text-xs leading-4 font-normal " + (failure ? "text-danger-fg" : "text-fg-muted")}
            >
              {failure ?? (phase === "running" || phase === "review" ? progress[phase] : app.description)}
            </span>
          </span>
        </span>
      }
    >
      {phase === "installed"
        ? (
          <span className="flex items-center gap-1.5 text-xs text-fg-muted">
            <CircleCheckIcon aria-hidden="true" size={16} className="text-valid" />Installed
          </span>
        )
        : phase !== "review" && (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            aria-label={"Install " + app.name}
            loading={phase === "running"}
            disabled={busy && phase !== "running"}
            onClick={onInstall}
          >
            {failure ? "Try again" : "Install"}
          </Button>
        )}
    </SettingsRow>
  )
}

/**
 * The apps step. It installs one app at a time.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppsStep({ state }: { readonly state: typeof SetupState.Type }) {
  const install = useSetupWrite(installApp)
  const [request, setRequest] = useState<Request>()
  const [asked, setAsked] = useState("")
  const running = (apps: ReadonlyArray<App> | undefined) =>
    apps?.some((app) => phaseOf(app, request) === "running") ?? false
  const { value: apps, failed } = useRepeatedRead(setupAppsAtom, running)
  const busy = install.pending || running(apps)
  const installed = apps?.some((app) => phaseOf(app, request) === "installed") ?? false

  if (!apps) {
    return (
      <StepBody open>
        {failed
          ? <p role="alert" className="text-[13px] leading-5 text-fg-muted">Couldn’t load the apps. Reload to retry.</p>
          : (
            <Skeleton loading label="Loading apps">
              <SettingsList className={stepList}>
                <SettingsRow title="An app" hint="What the app does for you" />
              </SettingsList>
            </Skeleton>
          )}
      </StepBody>
    )
  }

  return (
    <StepBody open={!installed && !busy}>
      <SettingsList className={stepList}>
        {apps.map((app) => (
          <AppRow
            key={app.slug}
            app={app}
            phase={phaseOf(app, request)}
            busy={busy || state.host !== "online"}
            refusal={asked === app.slug ? install.refusal?.text : undefined}
            onInstall={() => {
              if (app.digest === undefined) return
              setAsked(app.slug)
              void install.submit({ slug: app.slug, digest: app.digest }).then((exit) => {
                if (Exit.isSuccess(exit)) setRequest({ id: exit.value.id, slug: app.slug })
              })
            }}
          />
        ))}
        {!apps.length && <SettingsRow icon={<PackageIcon />} title="No apps to install" />}
      </SettingsList>
    </StepBody>
  )
}
