/**
 * Mounts the auth controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { Button } from "@envoyos/ui/button"
import { Form, type FormProps } from "@envoyos/ui/form"
import {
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
import { Label } from "@envoyos/ui/label"
import { useState } from "react"

import { AccessOption, type useAccessOptions } from "../components/AccessOption.tsx"
import { OwnerProfile, WorkspaceHeader } from "../components/OwnerProfile.tsx"
import { PasswordFields, PasswordForm } from "../components/PasswordFields.tsx"
import { RecoveryCodes, ReplaceRecoveryCodes } from "../components/RecoveryCodes.tsx"

type Setup = "browser" | "protected" | "recovery"

function SetupForm({ setup, onSubmit }: { setup: Setup; onSubmit: NonNullable<FormProps["onSubmit"]> }) {
  const restore = setup === "recovery"

  return (
    <AccessPanel showHeader={false}>
      <div id="passkeys" className="panel-surface">
        <Form id="setup-options" className="grid gap-3.5" method="post" onSubmit={onSubmit}>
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
          {setup === "browser" ? <Input id="secret" type="hidden" /> : (
            <Label className="block">
              Enrollment secret
              <Input
                id="secret"
                placeholder="Paste your enrollment secret"
                type="password"
                autoComplete="off"
                maxLength={512}
                spellCheck={false}
              />
            </Label>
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
        </Form>
      </div>
      <RecoveryCodes signInAgain={restore} />
      <p id="status" role="status"></p>
    </AccessPanel>
  )
}

function MoreOptions({ expanded }: { expanded: boolean }) {
  const [options, setOptions] = useState(expanded)

  return (
    <Button
      variant="unstyled"
      size="custom"
      type="button"
      className="access-options"
      aria-controls="recover-options invite-options passkeys-options pairing-options"
      aria-expanded={options}
      onClick={() => setOptions(!options)}
    >
      {options ? "Hide options" : "More options"}
    </Button>
  )
}

/**
 * Shared markup for live and preview sessions. Only the host binds requests.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountScreen({ owner, setup, options, onSubmit, onReplaceCodes }: {
  options: ReturnType<typeof useAccessOptions>
  onSubmit: NonNullable<FormProps["onSubmit"]>
  onReplaceCodes: () => void
  owner?: { readonly name: string | null; readonly image: string | null } | undefined
  setup?: Setup | undefined
}) {
  if (setup) return <SetupForm setup={setup} onSubmit={onSubmit} />

  const brand = identity?.apps.auth
  const workspace = owner?.name ?? (identity?.customName ? identity.name : undefined)

  return (
    <AccessPanel showHeader={false}>
      <section id="invitation-proof" hidden>
        <Mail />
        <h1>Verify invitation</h1>
        <p>Request a code at the email address on your invitation.</p>
        <Button variant="secondary" id="send-proof">Email me a code</Button>
        <Label className="block">
          Eight-digit code
          <Input id="proof" placeholder="00000000" autoComplete="one-time-code" inputMode="numeric" maxLength={8} />
        </Label>
        <Button variant="primary" id="check-proof">Verify code</Button>
      </section>
      <section id="review" hidden>
        <ShieldOff />
        <h1>Revoke access?</h1>
        <p>Confirm the access you want to remove.</p>
        <p id="target"></p>
        <PasswordForm onSubmit={onSubmit} action="verify-review" />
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
          <PasswordForm onSubmit={onSubmit} action="login" />
          <Button block shape="rounded" variant="secondary" id="login" data-mode="login">
            <Fingerprint />Sign in with passkey
          </Button>
          <MoreOptions expanded={!!options.page} />
        </div>
        <div id="account" hidden>
          <IdentityMark app="auth" size={44} fallback={owner?.image} />
          <div>
            <h1>{brand?.name ?? "Account"}</h1>
            <p>Security and access</p>
          </div>
        </div>
        <AccessOption
          options={options}
          name="recover"
          icon={<KeyRound size={17} />}
          title="Recover access"
          subtitle="Use a recovery code"
        >
          <p>Recovery removes your old password and passkeys and signs out other devices.</p>
          <Label className="block">
            Recovery code
            <Input
              id="recovery-code"
              placeholder="Paste a recovery code"
              type="password"
              autoComplete="off"
              maxLength={512}
              spellCheck={false}
            />
          </Label>
          <PasswordForm onSubmit={onSubmit} action="recover" />
          <Button variant="secondary" data-mode="recover">
            <KeyRound />Recover with a new passkey
          </Button>
        </AccessOption>
        <AccessOption
          options={options}
          name="invite"
          icon={<Ticket size={17} />}
          title="Join a workspace"
          subtitle="Use a guest invitation"
        >
          <Label className="block">
            Invitation code
            <Input
              id="secret"
              placeholder="Paste your invitation code"
              type="password"
              autoComplete="off"
              maxLength={512}
              spellCheck={false}
            />
          </Label>
          <Button variant="primary" data-mode="guest">Accept invitation</Button>
          <Button variant="secondary" id="claim">Use an existing guest account</Button>
        </AccessOption>
        <AccessOption
          options={options}
          name="passkeys"
          icon={<ShieldCheck size={17} />}
          title="Manage owner access"
          subtitle="Password, passkeys and recovery codes"
        >
          <p>Verify your identity before changing your sign-in details.</p>
          <PasswordForm onSubmit={onSubmit} action="verify-owner" />
          <Button variant="secondary" id="verify-owner" data-mode="login">
            <Fingerprint />Verify with passkey
          </Button>
          <div className="grid gap-2.5 border-t border-hairline pt-3">
            <p>Save a new username and password to sign out other owner sessions.</p>
            <PasswordForm onSubmit={onSubmit} action="change" />
          </div>
          <Button variant="secondary" data-mode="add">
            <PlusIcon />Add passkey
          </Button>
          <ReplaceRecoveryCodes onReplace={onReplaceCodes} />
        </AccessOption>
        <AccessOption
          options={options}
          name="pairing"
          icon={<Laptop size={17} />}
          title="Pair a device"
          subtitle="Review device permissions"
        >
          <Label className="block">
            Pairing code
            <Input id="pairing" autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX" />
          </Label>
          <PasswordForm onSubmit={onSubmit} action="verify-pairing" />
          <Button variant="secondary" id="verify-pairing">
            <Fingerprint />Verify with passkey
          </Button>
          <Button variant="primary" id="inspect">Review request</Button>
          <dl id="request"></dl>
          <Button variant="primary" id="approve" hidden>Approve device</Button>
          <Button id="cancel-review" variant="ghost">Cancel</Button>
        </AccessOption>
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
