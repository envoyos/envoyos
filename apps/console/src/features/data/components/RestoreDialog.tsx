/**
 * How to bring data back: one app from its recovery points, or the whole workspace on an empty server.
 * @stability unstable
 * @since 0.0.1
 */
import { Button, buttonVariants } from "@envoyos/ui/button"
import { CopyButton } from "@envoyos/ui/copy-button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { LayoutGridIcon, ServerIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import type { ReactNode } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"

function Command({ children }: { children: string }) {
  return (
    <span className="mt-1 flex h-8 items-center justify-between gap-2 rounded-md border border-hairline bg-field ps-3 pe-1">
      <code className="truncate text-xs text-fg select-all">{children}</code>
      <CopyButton iconOnly value={children} label="Copy command" />
    </span>
  )
}

function Step({ at, children }: { at: number; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2.5">
      <span
        aria-hidden="true"
        className="grid size-5 place-items-center rounded-full bg-field text-[11px] font-medium text-fg-muted tabular-nums"
      >
        {at}
      </span>
      <span className="leading-5">{children}</span>
    </li>
  )
}

/**
 * The restore dialog. The workspace restore never starts from here, because it replaces the server this page runs on.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RestoreDialog({ offsite, kitSaved, close }: {
  /** Backups are also kept away from this server. */
  offsite: boolean
  kitSaved: boolean
  close: () => void
}) {
  const { href } = useScreen()

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[520px]">
        <DialogHeader>
          <DialogTitle>Restore from a backup</DialogTitle>
          <DialogDescription>Anything changed after the backup is lost.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4 text-[13px]">
          <SettingsList aria-label="What to restore">
            <SettingsRow
              icon={<LayoutGridIcon />}
              title="One app"
              hint="Open the app and pick one of its recovery points."
            >
              <a className={buttonVariants({ variant: "secondary" })} href={href("applications")}>Open apps</a>
            </SettingsRow>
            <SettingsRow
              stacked
              icon={<ServerIcon />}
              title="The whole workspace"
              hint="For a lost or broken server. You need an empty one."
            >
              <ol className="grid w-full gap-2.5 ps-8 pb-1.5">
                <Step at={1}>Stop the old server, so the two never run together.</Step>
                {offsite ?
                  (
                    <>
                      <Step at={2}>
                        On the empty server, run
                        <Command>envoyos recover-browser</Command>
                      </Step>
                      <Step at={3}>Open your recovery kit there and choose a backup.</Step>
                    </>
                  ) :
                  (
                    <>
                      <Step at={2}>Copy the backup volume to the empty server. It is the only copy.</Step>
                      <Step at={3}>
                        Restore it with your recovery kit
                        <Command>envoyos recover --help</Command>
                      </Step>
                    </>
                  )}
                <Step at={4}>Test sign-in, guest access and messages before you use it again.</Step>
              </ol>
            </SettingsRow>
          </SettingsList>
          {!kitSaved && (
            <p role="alert" className="text-xs text-warning-fg">
              Save a recovery kit first. Without it no backup can be opened.
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
