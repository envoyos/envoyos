/**
 * Mounts the auth controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useOwner } from "@envoyos/react-host/Owner"
import { Button } from "@envoyos/ui/button"
import {
  ChevronRight,
  Fingerprint,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  PlusIcon,
  ShieldCheck,
  ShieldOff,
  Ticket
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Fragment, useState } from "react"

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
export function AccountScreen({ preview = false, setup }: {
  preview?: boolean
  setup?: "browser" | "protected" | "recovery" | undefined
}) {
  const SetupFields = setup ? "form" : Fragment
  const owner = useOwner(preview || !!setup, "auth")
  const brand = identity?.apps.auth
  const workspace = owner?.name ?? (identity?.customName ? identity.name : undefined)

  return (
    <AccessPanel showHeader={false}>
      <section id="invitation-proof" hidden>
        <Mail />
        <h1>Verify invitation</h1>
        <p>Request a code at the email address on your invitation.</p>
        <Button variant="secondary" id="send-proof">Email me a code</Button>
        <label>
          Eight-digit code
          <Input id="proof" placeholder="00000000" autoComplete="one-time-code" inputMode="numeric" maxLength={8} />
        </label>
        <Button variant="primary" id="check-proof">Verify code</Button>
      </section>
      <section id="review" hidden>
        <ShieldOff />
        <h1>Revoke access?</h1>
        <p>Confirm the access you want to remove.</p>
        <p id="target"></p>
        <Button id="verify-review" variant="secondary" data-mode="login">
          <Fingerprint />Verify with passkey
        </Button>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <Button id="cancel-revoke" variant="secondary">Cancel</Button>
          <Button id="revoke" variant="danger">Revoke access</Button>
        </div>
      </section>
      <div id="passkeys">
        <div id="welcome">
          <div className="account-emblem" aria-hidden="true">
            <IdentityMark app="auth" size={56} fallback={owner?.image} />
          </div>
          <h1>{brand?.title ?? (workspace ? "Sign in to " + workspace : "Sign in")}</h1>
          <p>{brand?.description ?? "Use your passkey to open your workspace."}</p>
          <Button block shape="rounded" variant="primary" id="login" data-mode="login">
            <Fingerprint />Sign in with passkey
          </Button>
          {!preview && !setup && !location.search && owner && owner.setup !== "complete" && (
            <a className="py-1" href="/auth?setup">Set up workspace</a>
          )}
          <MoreOptions />
        </div>
        <div id="account" hidden>
          <IdentityMark app="auth" size={44} fallback={owner?.image} />
          <div>
            <h1>{brand?.name ?? "Account"}</h1>
            <p>Security and access</p>
          </div>
        </div>
        <details name="access" id="setup-options" open={setup ? true : undefined}>
          <summary hidden={!!setup}>
            <KeyRound size={17} />
            <span>
              Set up or recover access<small>Invitations and recovery codes</small>
            </span>
            <ChevronRight size={15} />
          </summary>
          {setup && (
            <div className="grid justify-items-center gap-2.5 pb-3">
              <div className="account-emblem" aria-hidden="true">
                <IdentityMark app="auth" size={56} />
              </div>
              <h1>{setup === "recovery" ? "Recover workspace" : "Set up workspace"}</h1>
            </div>
          )}
          <SetupFields>
            {setup === "browser" ? <input id="secret" type="hidden" /> : (
              <label>
                {setup ? "Enrollment secret" : "Invitation or recovery code"}
                <Input
                  id="secret"
                  placeholder={setup ? "Paste your enrollment secret" : "Enter your secret or code"}
                  type="password"
                  autoComplete="off"
                  maxLength={512}
                  spellCheck={false}
                />
              </label>
            )}
            {setup === "recovery" ?
              (
                <Button type="submit" variant="primary" data-mode="bootstrap">
                  <Fingerprint />Create replacement passkey
                </Button>
              ) :
              setup && <OwnerProfile />}
          </SetupFields>
          <div hidden={!!setup} className="grid gap-2 pt-1">
            <Button variant="secondary" data-mode="guest">
              <Ticket />Accept invitation
            </Button>
            <Button variant="ghost" id="claim">Use an existing guest account</Button>
            <Button variant="secondary" data-mode="recover">
              <KeyRound />Recover account
            </Button>
          </div>
          {setup && (
            <p className="pt-2 text-center!">
              Already set up? <a href="/auth">Sign in</a>
            </p>
          )}
        </details>
        <details name="access" id="passkeys-options">
          <summary>
            <ShieldCheck size={17} />
            <span>
              Manage owner access<small>Passkeys and recovery codes</small>
            </span>
            <ChevronRight size={15} />
          </summary>
          <p>Verify your identity to manage your passkeys and recovery codes.</p>
          <Button variant="primary" data-mode="login">
            <Fingerprint />Verify with passkey
          </Button>
          <Button variant="secondary" data-mode="add">
            <PlusIcon />Add passkey
          </Button>
          <Button variant="secondary" data-mode="codes">
            <KeyRound />Replace recovery codes
          </Button>
        </details>
      </div>
      <section id="backup" hidden>
        <KeyRound />
        <h1>Save your recovery codes</h1>
        <p>Save these codes offline. You’ll only see them once. Using one invalidates the rest.</p>
        <pre id="codes"></pre>
        {setup === "recovery" ?
          <a id="continue" href="/auth">Sign in again</a> :
          <Button variant="primary" id="continue">Continue</Button>}
      </section>
      <details name="access" id="pairing-options">
        <summary>
          <Laptop size={17} />
          <span>
            Pair a device<small>Review device permissions</small>
          </span>
          <ChevronRight size={15} />
        </summary>
        <label>
          Pairing code
          <Input id="pairing" autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX" />
        </label>
        <Button variant="secondary" id="verify-pairing">
          <Fingerprint />Verify with passkey
        </Button>
        <Button variant="primary" id="inspect">Review request</Button>
        <dl id="request"></dl>
        <Button variant="primary" id="approve" hidden>Approve device</Button>
        <Button id="cancel-review" variant="ghost">Cancel</Button>
      </details>
      <Button variant="ghost" id="logout">
        <LogOut />Sign out
      </Button>
      <p id="status" role="status"></p>
      <Button id="guest-home" hidden variant="primary">Open Home</Button>
    </AccessPanel>
  )
}
