/**
 * Ends a session, a paired device or a share, each after a confirmation.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { type Device, type Session, sessionName, type Share } from "../model/access.ts"
import { deviceActions, sessionActions, shareActions } from "../model/accessActions.ts"
import { AccessConfirm } from "./AccessConfirm.tsx"

function RemoveDevice({ device, close }: { device: Device; close: () => void }) {
  return (
    <AccessConfirm
      id={device.id}
      title={"Remove " + device.name + "?"}
      action={deviceActions.revoke}
      request={(send) => send({ action: "revoke" })}
      close={close}
    >
      <p>It loses access right away. You can pair it again later.</p>
    </AccessConfirm>
  )
}

/**
 * The device row's menu, or nothing once the device was removed.
 * @internal
 */
export function DeviceMenu({ device }: { device: Device }) {
  const [open, setOpen] = useState(false)
  if (!deviceActions.revoke.available(device)) return null

  return (
    <>
      <RowMenu label={device.name}>
        <DropdownMenuItem onSelect={() => setOpen(true)}>{deviceActions.revoke.label}</DropdownMenuItem>
      </RowMenu>
      {open && <RemoveDevice device={device} close={() => setOpen(false)} />}
    </>
  )
}

/**
 * The device page's remove button, or nothing once the device was removed.
 * @internal
 */
export function RemoveDeviceButton({ device }: { device: Device }) {
  const [open, setOpen] = useState(false)
  if (!deviceActions.revoke.available(device)) return null

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>{deviceActions.revoke.label}</Button>
      {open && <RemoveDevice device={device} close={() => setOpen(false)} />}
    </>
  )
}

function StopSharing({ share, close }: { share: Share; close: () => void }) {
  return (
    <AccessConfirm
      id={share.id}
      title={"Stop sharing " + share.name + "?"}
      action={shareActions.unpublish}
      request={(send) => send({ action: "unpublish" })}
      close={close}
    >
      <p>
        The link stops working and open pages close. Files people already downloaded stay with them, and a download that
        has started can still finish.
      </p>
    </AccessConfirm>
  )
}

/**
 * The share row's menu, or nothing once the share ended.
 * @internal
 */
export function ShareMenu({ share }: { share: Share }) {
  const [open, setOpen] = useState(false)
  if (!shareActions.unpublish.available(share)) return null

  return (
    <>
      <RowMenu label={share.name}>
        <DropdownMenuItem onSelect={() => setOpen(true)}>{shareActions.unpublish.label}</DropdownMenuItem>
      </RowMenu>
      {open && <StopSharing share={share} close={() => setOpen(false)} />}
    </>
  )
}

/**
 * The open share's stop button, or nothing once the share ended.
 * @internal
 */
export function StopSharingButton({ share }: { share: Share }) {
  const [open, setOpen] = useState(false)
  if (!shareActions.unpublish.available(share)) return null

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>{shareActions.unpublish.label}</Button>
      {open && <StopSharing share={share} close={() => setOpen(false)} />}
    </>
  )
}

/**
 * Signs one of the owner's browsers out.
 * @internal
 */
export function SignOutButton({ session }: { session: Session }) {
  const [open, setOpen] = useState(false)
  const name = sessionName(session)

  return (
    <>
      <Button variant="secondary" aria-label={"Sign out " + name} onClick={() => setOpen(true)}>
        {sessionActions.signOut.label}
      </Button>
      {open && (
        <AccessConfirm
          id={session.id}
          title={session.current ? "Sign out of this device?" : "Sign out " + name + "?"}
          action={sessionActions.signOut}
          request={(send) => send({ action: "signOut" })}
          close={() => setOpen(false)}
        >
          <p>
            {session.current
              ? "You need your passkey or password to open EnvoyOS here again."
              : "It needs your passkey or password to open EnvoyOS again."}
          </p>
        </AccessConfirm>
      )}
    </>
  )
}
