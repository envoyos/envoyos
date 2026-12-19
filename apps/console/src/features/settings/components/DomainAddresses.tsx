/**
 * Copy the configured hostnames for system services and installed apps.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { IconButton } from "@envoyos/ui/icon-button"
import { CodeXmlIcon, CopyIcon, HouseIcon, LayoutDashboardIcon, PlugIcon, Share2Icon } from "@envoyos/ui/icons"

import { useScreen } from "../../../hooks/useScreen.ts"
import type { DomainHost } from "../model/domain.ts"

const services = [
  ["Home", HouseIcon],
  ["API", CodeXmlIcon],
  ["Console", LayoutDashboardIcon],
  ["Sharing", Share2Icon],
  ["MCP", PlugIcon]
] as const

/** @internal */
export function DomainAddresses(
  { setup, managed }: { setup: NonNullable<DomainHost["setup"]>; managed: DomainHost["managed"] }
) {
  const { notify } = useScreen()
  const apps = managed.map((app) => new URL(app.origin).hostname)

  return (
    <div className="grid items-start gap-5 @min-[820px]:grid-cols-2">
      {([["Workspace addresses", setup.hosts], ["App addresses", apps]] as const).map(([title, names]) =>
        names.length > 0 && (
          <section key={title} className="grid min-w-0 gap-3">
            <h3 className="text-sm font-medium text-ink">{title}</h3>
            <div className="divide-y divide-hairline rounded-xl border border-hairline">
              {names.map((name, index) => {
                const service = names === setup.hosts ? services[index] : undefined
                const Icon = service?.[1]

                return (
                  <div key={name} className="flex items-center justify-between gap-2 px-4 py-3">
                    <div className="grid min-w-0 gap-1">
                      <span className="flex items-center gap-1.5 font-medium">
                        {Icon
                          ? (
                            <>
                              <Icon size={16} className="text-fg-muted" />
                              {service[0]}
                            </>
                          )
                          : <AppLabel app={name.split(".")[0]!} />}
                      </span>
                      <code className="select-all pl-[22px] text-xs text-fg-muted">{name}</code>
                    </div>
                    <IconButton
                      className="shrink-0"
                      aria-label={"Copy " + name}
                      onClick={() =>
                        navigator.clipboard.writeText(name).then(
                          () => notify("Address copied"),
                          () => notify("Select the address and copy it manually.")
                        )}
                    >
                      <CopyIcon size={15} />
                    </IconButton>
                  </div>
                )
              })}
            </div>
          </section>
        )
      )}
    </div>
  )
}
