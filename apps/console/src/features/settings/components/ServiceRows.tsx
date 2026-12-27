/**
 * The services an owner sets up: one row each, with its state and the step that changes it.
 * @stability unstable
 * @since 0.0.1
 */
import type { InstallationProvider } from "@envoyos/protocol/HostProviders"
import { stepProviders } from "@envoyos/protocol/Setup"
import type { useSetup } from "@envoyos/react-host/setup/Save"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem, DropdownMenuSeparator } from "@envoyos/ui/dropdown-menu"
import { ArchiveIcon, FolderIcon, SparklesIcon, type SystemIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { StatusMark } from "@envoyos/ui/status"
import { type ReactNode, useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { ServiceCheck } from "../atoms/services.ts"
import { readService, type Service, services } from "../model/serviceRows.ts"
import type { HostChanges } from "./HostControls.tsx"
import { StepDialog } from "./StepDialog.tsx"

// A list row shrinks a bare icon, which would then look smaller than the brands beside it.
const glyph = (Icon: SystemIcon) => (
  <span className="grid place-items-center text-fg">
    <Icon size={20} />
  </span>
)

const marks: Record<Service["step"], ReactNode> = {
  files: glyph(FolderIcon),
  backups: glyph(ArchiveIcon),
  ai: glyph(SparklesIcon),
  telegram: <ProviderMark provider="telegram" />,
  axiom: <ProviderMark provider="axiom" />
}

const consequences: Record<typeof InstallationProvider.Type, string> = {
  r2: "Move your files to this server on the Storage page first. Files left in the bucket stay there.",
  backup: "New backups stay on this server only. Copies already in the bucket stay there.",
  axiom: "New logs stay on this server. Logs already in Axiom stay there.",
  telegram: "The bot stops answering, and alerts no longer reach your chat."
}

function ServiceMenu({ service, check, host }: {
  service: Service
  check: ServiceCheck | undefined
  host: HostChanges | undefined
}) {
  const { href } = useScreen()
  const provider = service.step === "ai" ? undefined : stepProviders[service.step]

  const leave = (mode: "disable" | "environment") => {
    if (!host || !provider) return

    const apps = check?.apps.map(humanize).join(", ")
    host.inspect(
      { action: "provider", provider, mode, fields: {}, keep: [], revision: host.status.revision },
      {
        title: mode === "disable" ? "Turn off " + service.name + "?" : "Use the server’s own settings?",
        note: consequences[provider] + (apps ? " Used by " + apps + "." : "")
      }
    )
  }

  const managed = !!host && !!provider && host.status[provider] === "managed"
  const configured = !!host && !!provider && !!host.status.credentials?.[provider]?.configured

  return (
    <RowMenu label={service.name}>
      {service.pages.map(([page, label]) => (
        <DropdownMenuItem key={page} render={<a href={href(page)} />}>{label}</DropdownMenuItem>
      ))}
      {(managed || configured) && <DropdownMenuSeparator />}
      {managed && provider !== "backup" && (
        <DropdownMenuItem disabled={host.disabled} onSelect={() => leave("environment")}>
          Use the server’s own settings
        </DropdownMenuItem>
      )}
      {configured && (
        <DropdownMenuItem destructive disabled={host.disabled} onSelect={() => leave("disable")}>
          Turn off
        </DropdownMenuItem>
      )}
    </RowMenu>
  )
}

/**
 * The five services. `host` is missing on a server without a host agent, which cannot turn one off from here.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServiceRows({ setup, checks, host }: {
  setup: ReturnType<typeof useSetup>
  checks: ReadonlyArray<ServiceCheck>
  host: HostChanges | undefined
}) {
  const [opened, open] = useState<Service>()
  const { state } = setup
  if (!state) return null

  return (
    <>
      <SettingsList>
        {services.map((service) => {
          const check = checks.find((item) => item.name === service.check)
          const { action, kind, text } = readService(service, state, check)

          return (
            <SettingsRow
              key={service.step}
              className="flex-nowrap gap-x-3"
              icon={marks[service.step]}
              title={service.name}
              hint={
                <span className="flex items-start gap-1.5">
                  {kind && (
                    <span className="mt-px shrink-0">
                      <StatusMark kind={kind} />
                    </span>
                  )}
                  <span className="min-w-0 wrap-anywhere">{text}</span>
                </span>
              }
            >
              {action && (
                <Button
                  variant="secondary"
                  aria-label={action + " " + service.name}
                  onClick={() => open(service)}
                >
                  {action}
                </Button>
              )}
              <ServiceMenu service={service} check={check} host={host} />
            </SettingsRow>
          )
        })}
      </SettingsList>
      {opened && <StepDialog key={opened.step} setup={setup} target={opened.target} close={() => open(undefined)} />}
    </>
  )
}
