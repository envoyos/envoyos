import { useAtomSet } from "@effect/atom-react/Hooks"
import type { Device } from "@envoyos/tide-domain/devices/Device"
import { Badge } from "@envoyos/tide-ui/badge"
import { SettingsRow } from "@envoyos/tide-ui/tide/settings/settings-section"
import { toast } from "@envoyos/tide-ui/toast"
import * as DateTime from "effect/DateTime"
import * as Exit from "effect/Exit"
import { BotIcon, KeyRoundIcon, PuzzleIcon, Trash2Icon } from "lucide-react"
import { useCallback, useState } from "react"
import { devicesReactivityKey, renameDeviceAtom, revokeDeviceAtom, securityReactivityKey } from "../atoms/settings.ts"
import { agoWords, scopeWords } from "../model/words.ts"
import { ConfirmDialog } from "./ConfirmDialog.tsx"
import { needsVerification, VerifyAccess } from "./DeviceAccess.tsx"
import { RenameDialog } from "./RenameDialog.tsx"
import { RowMenu } from "./RowMenu.tsx"

const KEYS = [devicesReactivityKey, securityReactivityKey]
const TRASH = <Trash2Icon />
const EXTENSION = <PuzzleIcon />
const AGENT = <BotIcon />
const TOKEN = <KeyRoundIcon />

/** One device token: what it may do and when it was last used, renamed or revoked from its menu. */
export function DeviceRow({ device, now }: { readonly device: Device; readonly now: number }) {
  const rename = useAtomSet(renameDeviceAtom(device.id), { mode: "promiseExit" })
  const revoke = useAtomSet(revokeDeviceAtom(device.id), { mode: "promiseExit" })
  const [renaming, setRenaming] = useState(false)
  const [revoking, setRevoking] = useState(false)
  const openRename = useCallback(() => setRenaming(true), [])
  const openRevoke = useCallback(() => setRevoking(true), [])

  const save = useCallback(async (name: string) => {
    const exit = await rename({ params: { id: device.id }, payload: { name }, reactivityKeys: KEYS })
    if (Exit.isSuccess(exit)) return true
    toast.error({ title: "The name wasn't saved", description: "Try again in a moment." })
    return false
  }, [device.id, rename])

  const confirmRevoke = useCallback(async () => {
    const exit = await revoke({ params: { id: device.id }, reactivityKeys: KEYS })
    if (Exit.isSuccess(exit)) {
      toast.success({ title: `${device.name} is revoked`, description: "Its token stops working now." })
    } else if (needsVerification(exit.cause)) {
      toast.error({ title: "Verification required", description: <VerifyAccess /> })
    } else toast.error({ title: `${device.name} still works`, description: "Try again in a moment." })
  }, [device.id, device.name, revoke])

  const lastUsed = device.lastUsedAt === null ?
    "never used" :
    `used ${agoWords(DateTime.toDateUtc(device.lastUsedAt), new Date(now))}`

  const expiration = device.expiresAt
    ? " Expires " + DateTime.toDateUtc(device.expiresAt).toLocaleDateString() + "."
    : ""

  return (
    <SettingsRow
      icon={device.scopes.includes("ingest") ? EXTENSION : device.scopes.includes("write") ? AGENT : TOKEN}
      title={
        <>
          <span className="truncate">{device.name}</span>
          {device.lastUsedAt === null ? <Badge tone="neutral" size="sm">New</Badge> : null}
        </>
      }
      description={`${scopeWords(device.scopes)}, ${lastUsed}.${expiration}`}
    >
      <RowMenu name={device.name} remove="Revoke" onRename={openRename} onRemove={openRevoke} />
      <RenameDialog
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename the device"
        label="Name"
        name={device.name}
        max={50}
        onSave={save}
      />
      <ConfirmDialog
        open={revoking}
        onOpenChange={setRevoking}
        icon={TRASH}
        title={`Revoke ${device.name}?`}
        description={device.scopes.includes("ingest") ?
          "Its token stops working at once. To connect the extension again, pair it with a new code." :
          "Its token stops working at once. The agent using it needs a new one."}
        action="Revoke"
        onConfirm={confirmRevoke}
      />
    </SettingsRow>
  )
}
