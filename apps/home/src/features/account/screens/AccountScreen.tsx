/**
 * Mounts the auth controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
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
import { useState } from "react"

import { OwnerProfile, WorkspaceHeader } from "../components/OwnerProfile.tsx"
import { PasswordFields, PasswordForm } from "../components/PasswordFields.tsx"
import { RecoveryCodes } from "../components/RecoveryCodes.tsx"

type Setup = "browser" | "protected" | "recovery"

function SetupForm({ setup }: { setup: Setup }) {
  const restore = setup === "recovery"

  return (
    <AccessPanel showHeader={false}>
      <div id="passkeys" className="panel-surface">
        <form id="setup-options" method="post">
          {restore ?
            (
              <div className="grid justify-items-center gap-2.5 pb-3">
                <div className="account-emblem" aria-hidden="true">
                  <IdentityMark app="auth" size={56} />
                </div>
                <h1>Recover workspace</h1>
              </div>
            ) :
            <WorkspaceHeader />}
          {setup === "browser" ? <input id="secret" type="hidden" /> : (
            <label>
              Enrollment secret
              <Input
                id="secret"
                placeholder="Paste your enrollment secret"
                type="password"
                autoComplete="off"
                maxLength={512}
                spellCheck={false}
              />
            </label>
          )}
          {restore ?
            (
              <>
                <PasswordFields create />
                <Button type="submit" variant="primary" data-mode="bootstrap">
                  <KeyRound />Recover workspace
                </Button>
              </>
            ) :
            <OwnerProfile />}
        </form>
      </div>
      <RecoveryCodes signInAgain={restore} />
      <p id="status" role="status"></p>
    </AccessPanel>
  )
}

function MoreOptions({ expanded }: { expanded: boolean }) {
  const [options, setOptions] = useState(expanded)

  return (
    <button
      type="button"
      className="access-options"
      aria-controls="recover-options invite-options passkeys-options pairing-options"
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
export function AccountScreen({ owner, setup }: {
  owner?: { readonly name: string | null; readonly image: string | null } | undefined
  setup?: Setup | undefined
}) {
  if (setup) return <SetupForm setup={setup} />

  const parameters = new URLSearchParams(location.search)
  const page = ["recover", "invite", "passkeys", "pairing"].find((name) => parameters.has(name))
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
        <PasswordForm action="verify-review" />
        <Button id="verify-review" variant="secondary" data-mode="login">
          <Fingerprint />Verify with passkey
        </Button>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <Button id="cancel-revoke" variant="secondary">Cancel</Button>
          <Button id="revoke" variant="danger">Revoke access</Button>
        </div>
      </section>
      <div id="passkeys" className="panel-surface">
        <div id="welcome">
          <div className="account-emblem" aria-hidden="true">
            <IdentityMark app="auth" size={56} fallback={owner?.image} />
          </div>
          <h1>{brand?.title ?? (workspace ? "Sign in to " + workspace : "Sign in")}</h1>
          {brand?.description && <p>{brand.description}</p>}
          <PasswordForm action="login" />
          <Button block shape="rounded" variant="secondary" id="login" data-mode="login">
            <Fingerprint />Sign in with passkey
          </Button>
          <MoreOptions expanded={!!page} />
        </div>
        <div id="account" hidden>
          <IdentityMark app="auth" size={44} fallback={owner?.image} />
          <div>
            <h1>{brand?.name ?? "Account"}</h1>
            <p>Security and access</p>
          </div>
        </div>
        <details name="access" id="recover-options" open={page === "recover" || undefined}>
          <summary>
            <KeyRound size={17} />
            <span>
              Recover access<small>Use a recovery code</small>
            </span>
            <ChevronRight size={15} />
          </summary>
          <p>Recovery removes your old password and passkeys and signs out other devices.</p>
          <label>
            Recovery code
            <Input
              id="recovery-code"
              placeholder="Paste a recovery code"
              type="password"
              autoComplete="off"
              maxLength={512}
              spellCheck={false}
            />
          </label>
          <PasswordForm action="recover" />
          <Button variant="secondary" data-mode="recover">
            <KeyRound />Recover with a new passkey
          </Button>
        </details>
        <details name="access" id="invite-options" open={page === "invite" || undefined}>
          <summary>
            <Ticket size={17} />
            <span>
              Join a workspace<small>Use a guest invitation</small>
            </span>
            <ChevronRight size={15} />
          </summary>
          <label>
            Invitation code
            <Input
              id="secret"
              placeholder="Paste your invitation code"
              type="password"
              autoComplete="off"
              maxLength={512}
              spellCheck={false}
            />
          </label>
          <Button variant="primary" data-mode="guest">Accept invitation</Button>
          <Button variant="secondary" id="claim">Use an existing guest account</Button>
        </details>
        <details name="access" id="passkeys-options" open={page === "passkeys" || undefined}>
          <summary>
            <ShieldCheck size={17} />
            <span>
              Manage owner access<small>Password, passkeys and recovery codes</small>
            </span>
            <ChevronRight size={15} />
          </summary>
          <p>Verify your identity before changing your sign-in details.</p>
          <PasswordForm action="verify-owner" />
          <Button variant="secondary" id="verify-owner" data-mode="login">
            <Fingerprint />Verify with passkey
          </Button>
          <div className="border-t border-hairline pt-3">
            <p>Save a new username and password to sign out other owner sessions.</p>
            <PasswordForm action="change" />
          </div>
          <Button variant="secondary" data-mode="add">
            <PlusIcon />Add passkey
          </Button>
          <Button variant="secondary" data-mode="codes">
            <KeyRound />Replace recovery codes
          </Button>
        </details>
        <details name="access" id="pairing-options" open={page === "pairing" || undefined}>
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
          <PasswordForm action="verify-pairing" />
          <Button variant="secondary" id="verify-pairing">
            <Fingerprint />Verify with passkey
          </Button>
          <Button variant="primary" id="inspect">Review request</Button>
          <dl id="request"></dl>
          <Button variant="primary" id="approve" hidden>Approve device</Button>
          <Button id="cancel-review" variant="ghost">Cancel</Button>
        </details>
      </div>
      <RecoveryCodes signInAgain={false} />
      <Button variant="ghost" id="logout">
        <LogOut />Sign out
      </Button>
      <p id="status" role="status"></p>
      <Button id="guest-home" hidden variant="primary">Open Home</Button>
    </AccessPanel>
  )
}
