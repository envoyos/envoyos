/**
 * Sign-in for a finished workspace, with recovery, invitations, owner access and pairing under "More options".
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { origins } from "@envoyos/react/Branding"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Fingerprint, KeyRound, Laptop, LogOut, ShieldCheck, Ticket } from "@envoyos/ui/icons"
import { useRef, useState } from "react"

import { logoutAtom, passkeyAtom } from "../atoms/identity.ts"
import { passkeysSupported } from "../atoms/passkeys.ts"
import { AccessOption } from "../components/AccessOption.tsx"
import { InvitationProof } from "../components/InvitationProof.tsx"
import { JoinPanel } from "../components/JoinPanel.tsx"
import { ManageAccessPanel } from "../components/ManageAccessPanel.tsx"
import { PairingPanel, type Review } from "../components/PairingPanel.tsx"
import { PasswordForm } from "../components/PasswordForm.tsx"
import { RecoverPanel } from "../components/RecoverPanel.tsx"
import { RecoveryCodes } from "../components/RecoveryCodes.tsx"
import { StatusLine } from "../components/StatusLine.tsx"
import { type AccountHost, CeremonyContext, type Status, useCeremony } from "../hooks/useCeremony.ts"
import type { AccessPage, AccountMode } from "../model/accountMode.ts"
import { passwordRefused, verificationFailed } from "../model/failureCopy.ts"
import { continuesAuthorization, resumeTarget } from "../model/resumeTarget.ts"

/**
 * Where a sign-in screen starts. A preview opens a later state directly.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SignInStart {
  readonly status?: Status | undefined
  readonly signedIn?: boolean | undefined
  readonly codes?: ReadonlyArray<string> | undefined
  readonly review?: Review | undefined
}

type SignInMode = Extract<AccountMode, { readonly _tag: "SignIn" | "Claim" | "Invitation" }>

function startPage(mode: SignInMode) {
  if (mode._tag === "SignIn") return mode.page

  return mode._tag === "Claim" ? "invite" : undefined
}

/**
 * The sign-in screen for the `SignIn`, `Claim` and `Invitation` modes.
 *
 * @stability unstable
 * @category screens
 * @since 0.0.1
 */
export function SignInScreen({ mode, owner, host, start }: {
  readonly mode: SignInMode
  readonly owner?: { readonly name: string | null; readonly image: string | null } | undefined
  readonly host: AccountHost
  readonly start?: SignInStart | undefined
}) {
  const ceremony = useCeremony(
    start?.status ??
      (mode._tag === "Claim" ? { text: "Accept with a new passkey or verify your existing guest passkey." } : undefined)
  )
  const { busy, run, setStatus } = ceremony
  const [passkeys] = useState(passkeysSupported)
  const [page, setPage] = useState<AccessPage | undefined>(() => startPage(mode))
  const [link, setLink] = useState(mode._tag === "Invitation" ? mode.link : undefined)
  const [invitation, setInvitation] = useState(mode._tag === "Claim" ? mode.invitation : "")
  const [signedIn, setSignedIn] = useState(start?.signedIn ?? false)
  const [codes, setCodes] = useState(start?.codes)
  const [guest, setGuest] = useState(false)
  const [cleared, setCleared] = useState(0)
  const openHome = useRef(false)
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  const logout = useAtomSet(logoutAtom, { mode: "promiseExit" })

  const brand = identity?.apps.auth
  const workspace = owner?.name ?? (identity?.customName ? identity.name : undefined)

  function showAccount(visible: boolean) {
    setSignedIn(visible)
    setPage(undefined)
  }

  function resume() {
    setCodes(undefined)

    const target = resumeTarget(location.search, openHome.current)
    if (target) host.leave(target)
  }

  // A direct sign-in exchanges the Home cookie for an API grant on the way out. Anything else stays here, so Home
  // renews its grant when the owner returns.
  function signedInAs(result: typeof Enrollment.Type, text: string, direct: boolean) {
    setStatus({ text: result.codes ? "" : text })
    if (result.kind !== "guest") showAccount(true)

    openHome.current = direct
    host.renew(!direct || continuesAuthorization(location.search))

    if (result.codes) setCodes(result.codes)
    else resume()
  }

  function verifiedOwner() {
    host.renew(true)
    setSignedIn(true)
    setPage("passkeys")
    setStatus({ text: "Identity verified. You can now change your sign-in details." })
  }

  function verifiedForPairing() {
    host.renew(true)
    setSignedIn(true)
    setStatus({ text: "Identity verified. Review the pairing request." })
  }

  // A request under review needs no other code, so the invitation and recovery codes typed here are dropped.
  function reviewing() {
    setInvitation("")
    setCleared((count) => count + 1)
  }

  function joined(id: string) {
    host.renew(true)
    setGuest(true)
    setStatus({ text: "Waiting for owner approval. Confirm your guest ID with the owner: " + id })
  }

  function changePage(next: AccessPage | undefined) {
    if (!busy && !guest) setStatus({ text: "" })
    setPage(next)
  }

  return (
    <CeremonyContext value={{ ...ceremony, host, passkeys }}>
      <AccessPanel showHeader={false}>
        {link && (
          <InvitationProof
            link={link}
            onVerified={(verified) => {
              setLink(undefined)
              setInvitation(verified)
              setPage("invite")
              setStatus({
                text: "Address verified. Accept the invitation with a passkey or use your existing guest account."
              })
            }}
          />
        )}
        <div id="passkeys" className="panel-surface">
          <div id="welcome">
            <div className="account-emblem" aria-hidden="true">
              <IdentityMark app="auth" size={56} fallback={owner?.image} />
            </div>
            <h1>{brand?.title ?? (workspace ? "Sign in to " + workspace : "Sign in")}</h1>
            {brand?.description && <p>{brand.description}</p>}
            <PasswordForm
              action="login"
              label="Sign in"
              primary
              fallback={passwordRefused}
              onSignedIn={(result) => signedInAs(result, "Signed in.", true)}
            />
            {passkeys && (
              <Button
                block
                shape="rounded"
                variant="secondary"
                id="login"
                data-mode="login"
                disabled={busy}
                onClick={() =>
                  run(
                    () => passkey({ mode: "login" }),
                    verificationFailed,
                    (result) => signedInAs(result, "Signed in.", true)
                  )}
              >
                <Fingerprint />Sign in with passkey
              </Button>
            )}
            <MoreOptions
              expanded={!!page}
              onToggle={() => {
                if (!busy && !guest) setStatus({ text: "" })
              }}
            />
          </div>
          <div id="account" hidden={!signedIn}>
            <IdentityMark app="auth" size={44} fallback={owner?.image} />
            <div>
              <h1>{brand?.name ?? "Account"}</h1>
              <p>Security and access</p>
            </div>
          </div>
          <AccessOption
            page={page}
            onPageChange={changePage}
            name="recover"
            icon={<KeyRound size={17} />}
            title="Recover access"
            subtitle="Use a recovery code"
          >
            <RecoverPanel key={cleared} onRecovered={(result) => signedInAs(result, "Signed in.", true)} />
          </AccessOption>
          <AccessOption
            page={page}
            onPageChange={changePage}
            name="invite"
            icon={<Ticket size={17} />}
            title="Join a workspace"
            subtitle="Use a guest invitation"
          >
            <JoinPanel key={cleared + ":" + invitation} invitation={invitation} onJoined={joined} />
          </AccessOption>
          <AccessOption
            page={page}
            onPageChange={changePage}
            name="passkeys"
            icon={<ShieldCheck size={17} />}
            title="Manage owner access"
            subtitle="Password, passkeys and recovery codes"
          >
            <ManageAccessPanel
              onVerified={verifiedOwner}
              onChanged={(result, text) => signedInAs(result, text, false)}
              onCodes={(replaced) => {
                openHome.current = false
                setStatus({ text: "" })
                setCodes(replaced)
              }}
            />
          </AccessOption>
          <AccessOption
            page={page}
            onPageChange={changePage}
            name="pairing"
            icon={<Laptop size={17} />}
            title="Pair a device"
            subtitle="Review device permissions"
          >
            <PairingPanel onVerified={verifiedForPairing} onReview={reviewing} initialReview={start?.review} />
          </AccessOption>
        </div>
        <RecoveryCodes codes={codes} signInAgain={false} onContinue={resume} />
        <Button
          variant="ghost"
          id="logout"
          disabled={busy}
          onClick={() =>
            run(() => logout(), verificationFailed, () => {
              host.renew(false)
              showAccount(false)
              setCodes(undefined)
              setGuest(false)
              setStatus({ text: "Signed out." })
            })}
        >
          <LogOut />Sign out
        </Button>
        <StatusLine status={ceremony.status} />
        {guest && (
          <Button
            variant="primary"
            id="guest-home"
            onClick={() => host.leave(origins("home").api + "/system/login?destination=home")}
          >
            Open Home
          </Button>
        )}
      </AccessPanel>
    </CeremonyContext>
  )
}

function MoreOptions({ expanded, onToggle }: { readonly expanded: boolean; readonly onToggle: () => void }) {
  const [options, setOptions] = useState(expanded)

  return (
    <Button
      variant="unstyled"
      size="custom"
      type="button"
      className="access-options"
      aria-controls="recover-options invite-options passkeys-options pairing-options"
      aria-expanded={options}
      onClick={() => {
        onToggle()
        setOptions(!options)
      }}
    >
      {options ? "Hide options" : "More options"}
    </Button>
  )
}
