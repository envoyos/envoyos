/**
 * Mounts the auth controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { useOwner } from "@envoyos/react/Owner"
import { AccessPanel } from "@envoyos/ui/access-panel"
import { Button } from "@envoyos/ui/button"
import {
  ChevronRight,
  Fingerprint,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  ShieldCheck,
  ShieldOff,
  Ticket
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { BrandMark } from "@envoyos/ui/logo"
import { useState } from "react"

import { OwnerProfile } from "../components/OwnerProfile.tsx"

function MoreOptions() {
  const [options, setOptions] = useState(false)

  return (
    <button
      type="button"
      className="access-options"
      aria-controls="setup-options passkeys-options pairing-options"
      aria-expanded={options}
      onClick={() => setOptions(!options)}
    >
      {options ? "Hide options" : "More options"}
    </button>
  )
}

/**
 * Shared markup for live and preview sessions. Only the host binds requests.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountScreen({ preview = false }: { preview?: boolean }) {
  const owner = useOwner(preview)

  return (
    <AccessPanel>
      <section id="invitation-proof" hidden>
        <Mail />
        <h1>Verify invitation</h1>
        <Button variant="secondary" id="send-proof">Email me a code</Button>
        <label>
          Eight-digit code
          <Input id="proof" autoComplete="one-time-code" inputMode="numeric" maxLength={8} />
        </label>
        <Button variant="secondary" id="check-proof">Verify code</Button>
      </section>
      <section id="review" hidden>
        <ShieldOff />
        <h1>Revoke access?</h1>
        <p id="target"></p>
        <Button id="revoke" variant="danger">Revoke access</Button>
      </section>
      <div id="passkeys">
        <div id="welcome">
          <div className="account-emblem" aria-hidden="true">
            {owner?.image ? <img alt="" src={owner.image} className="size-16 rounded-2xl" /> : <BrandMark size={64} />}
          </div>
          <h1>{owner?.name ? "Sign in to " + owner.name : "Sign in"}</h1>
          <Button block shape="rounded" variant="primary" id="login" data-mode="login">
            <Fingerprint />Sign in with passkey
          </Button>
          <MoreOptions />
        </div>
        <div id="account" hidden>
          <h1>Account</h1>
          <p>Security and access</p>
        </div>
        <details name="access" id="setup-options">
          <summary>
            <KeyRound size={17} />
            <span>
              Set up or recover access<small>Invitations, enrollment and recovery</small>
            </span>
            <ChevronRight size={15} />
          </summary>
          <label>
            Enrollment secret, invitation or recovery code
            <Input id="secret" type="password" autoComplete="off" maxLength={512} spellCheck={false} />
          </label>
          <OwnerProfile />
          <Button variant="secondary" data-mode="guest">
            <Ticket />Accept invitation
          </Button>
          <Button variant="ghost" id="claim">Use an existing guest account</Button>
          <Button variant="secondary" data-mode="recover">
            <KeyRound />Recover account
          </Button>
        </details>
        <details name="access" id="passkeys-options">
          <summary>
            <ShieldCheck size={17} />
            <span>
              Manage owner access<small>Passkeys and recovery codes</small>
            </span>
            <ChevronRight size={15} />
          </summary>
          <Button variant="ghost" data-mode="login">
            <Fingerprint />Verify with passkey
          </Button>
          <Button variant="secondary" data-mode="add">Add passkey</Button>
          <Button variant="secondary" data-mode="codes">Replace recovery codes</Button>
        </details>
      </div>
      <section id="backup" hidden>
        <KeyRound />
        <h1>Save your recovery codes</h1>
        <p>Store them offline. These appear once. Using one invalidates all remaining codes.</p>
        <pre id="codes"></pre>
        <Button variant="primary" id="continue">Continue</Button>
      </section>
      <details name="access" id="pairing-options">
        <summary>
          <Laptop size={17} />
          <span>
            Pair a device<small>Connect a new device with a code</small>
          </span>
          <ChevronRight size={15} />
        </summary>
        <label>
          Pairing code
          <Input id="pairing" autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX" />
        </label>
        <Button variant="secondary" id="inspect">Review request</Button>
        <dl id="request"></dl>
        <Button variant="primary" id="approve" hidden>Approve device</Button>
        <Button id="cancel-review" variant="ghost">Cancel</Button>
      </details>
      <Button variant="ghost" id="logout">
        <LogOut />Sign out
      </Button>
      <p id="status" role="status"></p>
    </AccessPanel>
  )
}
