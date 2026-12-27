/**
 * What the owner does with one app from its row or its header: open it, and a menu for the rest.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed } from "@envoyos/protocol/Agent"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import {
  ArrowUpRightIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  SettingsIcon,
  type SystemIcon,
  Trash2Icon
} from "@envoyos/ui/icons"
import { type ReactNode, useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { HostRequests } from "../hooks/useHostRequests.ts"
import type { ApplicationRow } from "../model/application.ts"
import { type HostAction, hostActionLabels, hostActionsOf, runsAtOnce } from "../model/hostActions.ts"
import { restoring } from "../model/installation.ts"
import { applicationTab } from "../model/tabs.ts"
import { AppActionDialog } from "./AppActionDialog.tsx"

const icons: Partial<Record<HostAction, SystemIcon>> = {
  start: PlayIcon,
  enable: PlayIcon,
  restart: RefreshCwIcon,
  stop: PauseIcon,
  remove: Trash2Icon
}

// The menu keeps what an owner reaches for. The app's Settings tab has every action.
const everyday: ReadonlyArray<HostAction> = ["start", "enable", "restart", "stop", "remove"]

/**
 * The address an app opens at, or `undefined` while it cannot open.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function openAddress({ installation, host }: ApplicationRow, managed?: typeof Managed.Type) {
  if (!installation) return host ? "https://" + host : undefined
  if (!installation.web || installation.status !== "active" || managed?.paused) return undefined

  return installation.healthy || managed?.sleeping ? installation.origin : undefined
}

/**
 * The app's main button: Open, or Start and Turn on for an app that cannot open yet.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OpenApp({ app, managed, requests, primary = false }: {
  app: ApplicationRow
  managed: typeof Managed.Type | undefined
  requests: HostRequests
  primary?: boolean
}) {
  const variant = primary ? "primary" : "secondary"
  const address = openAddress(app, managed)
  if (address) {
    return (
      <a
        className={buttonVariants({ variant })}
        href={address}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={"Open " + app.name}
      >
        Open {primary && <ArrowUpRightIcon />}
      </a>
    )
  }

  const action = managed?.status === "disabled"
    ? "enable"
    : managed?.status === "active" && (managed.paused || !managed.running)
    ? "start"
    : undefined
  if (!managed || !action) return null

  const { id, slug, revision } = managed

  return (
    <Button
      variant={variant}
      disabled={requests.disabled}
      aria-label={hostActionLabels[action] + " " + app.name}
      onClick={() => requests.send({ action, id, slug, revision })}
    >
      {hostActionLabels[action]}
    </Button>
  )
}

/**
 * The app's menu. `children` go first, such as links to its logs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppMenu({ app, managed, requests, children }: {
  app: ApplicationRow
  managed: typeof Managed.Type | undefined
  requests: HostRequests
  children?: ReactNode
}) {
  const { href } = useScreen()
  const [action, choose] = useState<HostAction>()

  const { host, send } = requests
  const disabled = requests.disabled || !managed || !host || restoring(host, managed.id)
  const actions = managed ? hostActionsOf(managed).filter((item) => everyday.includes(item)) : []

  return (
    <>
      <RowMenu label={app.name}>
        {children}
        <DropdownMenuItem icon={<SettingsIcon />} render={<a href={applicationTab(href, app.id, "settings")} />}>
          Settings
        </DropdownMenuItem>
        {managed && actions.map((item) => {
          const Icon = icons[item]

          return (
            <DropdownMenuItem
              key={item}
              disabled={disabled}
              destructive={item === "remove"}
              icon={Icon && <Icon />}
              onSelect={() => {
                if (runsAtOnce(item) && (item === "start" || item === "enable")) {
                  send({ action: item, id: managed.id, slug: managed.slug, revision: managed.revision })
                } else choose(item)
              }}
            >
              {hostActionLabels[item]}
            </DropdownMenuItem>
          )
        })}
      </RowMenu>
      {action && managed && (
        <AppActionDialog
          app={managed}
          name={app.name}
          action={action}
          send={send}
          disabled={disabled}
          close={() => choose(undefined)}
        />
      )}
    </>
  )
}
