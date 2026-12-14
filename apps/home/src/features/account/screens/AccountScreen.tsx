/**
 * Mounts the auth controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar, Button, Field, GlassPane, Input } from "@envoyos/glass-ui"
import { useOwner } from "@envoyos/react-host/Owner"
import { installation } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { useState } from "react"

import { ThemeSwitch } from "../../home/components/Controls.tsx"
import { Wallpaper } from "../../home/components/Wallpaper.tsx"
import { readAppearance } from "../../home/model/appearance.ts"
import { AccountSymbol } from "../components/AccountSymbol.tsx"
import { OwnerProfile } from "../components/OwnerProfile.tsx"

function LockClock() {
  const now = useNow(10000)
  const zone = { timeZone: installation?.timeZone }
  const date = now.toLocaleDateString(installation?.locale, { ...zone, weekday: "long", month: "long", day: "numeric" })
  const time = new Intl.DateTimeFormat(installation?.locale, { ...zone, hour: "numeric", minute: "2-digit" })
  return (
    <time className="lock-clock" dateTime={now.toISOString()} aria-label={date + ", " + time.format(now)}>
      {date}
      <strong>
        {time.formatToParts(now).filter((part) => part.type !== "dayPeriod").map((part) => part.value).join("").trim()}
      </strong>
    </time>
  )
}

function MoreOptions() {
  const [options, setOptions] = useState(false)

  return (
    <Button
      size="small"
      variant="clear"
      type="button"
      className="access-options"
      aria-controls="setup-options passkeys-options pairing-options"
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
export function AccountScreen({ preview = false }: { preview?: boolean }) {
  const owner = useOwner(preview, "auth")
  const brand = installation?.apps.auth
  const workspace = installation?.customName ? installation.name : owner?.name

  const avatar = brand?.logoDark ?? brand?.logo ?? brand?.icon ?? owner?.image
  const [background] = useState(() => readAppearance(preview).appearance.wallpaper)

  return (
    <main className="lock-screen">
      <Wallpaper source={background} className="lock-wall" />
      <header>
        <span>{installation?.name}</span>
        <ThemeSwitch className="w-28" />
      </header>
      <LockClock />
      <GlassPane radius={30} className="lock-content">
        <section id="invitation-proof" hidden>
          <AccountSymbol name="mail" />
          <h1>Verify invitation</h1>
          <Button block type="button" id="send-proof">Email me a code</Button>
          <Field.Root className="text-left">
            <Field.Label>Eight-digit code</Field.Label>
            <Input
              className="w-full"
              id="proof"
              name="proof"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={8}
            />
          </Field.Root>
          <Button block type="button" variant="prominent" id="check-proof">Verify code</Button>
        </section>
        <section id="review" hidden>
          <AccountSymbol name="alert" />
          <h1>Revoke access?</h1>
          <p id="target"></p>
          <Button block type="button" id="revoke" variant="prominent" tint="var(--glass-ui-danger)">
            Revoke access
          </Button>
        </section>
        <div id="passkeys">
          <div id="welcome">
            <Avatar
              className="lock-avatar"
              src={avatar ?? ""}
              size={76}
              fallback={
                <svg aria-hidden="true" width="56" height="56" viewBox="0 0 64 64" fill="currentColor">
                  <circle cx="32" cy="23" r="11" />
                  <path d="M9 59c0-13 10-20 23-20s23 7 23 20v5H9Z" />
                </svg>
              }
            />
            <h1>{brand?.title ?? workspace ?? "Welcome"}</h1>
            {brand?.description && <p>{brand.description}</p>}

            <Button block type="button" variant="prominent" id="login" data-mode="login">
              <AccountSymbol name="fingerprint" />Sign in with passkey
            </Button>

            <MoreOptions />
          </div>
          <div id="account" hidden>
            <h1>{brand?.name ?? "Account"}</h1>
            <p>Security and access</p>
          </div>
          <details name="access" id="setup-options">
            <summary>
              <GlassPane className="w-full" radius={16}>
                <span className="access-row">
                  <AccountSymbol name="key" size={17} />
                  <span>
                    Set up or recover access<small>Invitations, enrollment and recovery</small>
                  </span>
                  <AccountSymbol name="right" size={15} />
                </span>
              </GlassPane>
            </summary>
            <Field.Root className="text-left">
              <Field.Label>Enrollment secret, invitation or recovery code</Field.Label>
              <Input
                className="w-full"
                id="secret"
                name="secret"
                type="password"
                autoComplete="off"
                maxLength={512}
                spellCheck={false}
              />
            </Field.Root>
            <OwnerProfile />
            <Button block type="button" data-mode="guest">
              <AccountSymbol name="mail" />Accept invitation
            </Button>
            <Button block type="button" variant="clear" id="claim">Use an existing guest account</Button>
            <Button block type="button" data-mode="recover">
              <AccountSymbol name="key" />Recover account
            </Button>
          </details>
          <details name="access" id="passkeys-options">
            <summary>
              <GlassPane className="w-full" radius={16}>
                <span className="access-row">
                  <AccountSymbol name="shield" size={17} />
                  <span>
                    Manage owner access<small>Passkeys and recovery codes</small>
                  </span>
                  <AccountSymbol name="right" size={15} />
                </span>
              </GlassPane>
            </summary>
            <Button block type="button" variant="clear" data-mode="login">
              <AccountSymbol name="fingerprint" />Verify with passkey
            </Button>
            <Button block type="button" data-mode="add">Add passkey</Button>
            <Button block type="button" data-mode="codes">Replace recovery codes</Button>
          </details>
        </div>
        <section id="backup" hidden>
          <AccountSymbol name="key" />
          <h1>Save your recovery codes</h1>
          <p>Store them offline. These appear once. Using one invalidates all remaining codes.</p>
          <pre id="codes"></pre>
          <Button block type="button" variant="prominent" id="continue">Continue</Button>
        </section>
        <details name="access" id="pairing-options">
          <summary>
            <GlassPane className="w-full" radius={16}>
              <span className="access-row">
                <AccountSymbol name="laptop" size={17} />
                <span>
                  Pair a device<small>Connect a new device with a code</small>
                </span>
                <AccountSymbol name="right" size={15} />
              </span>
            </GlassPane>
          </summary>
          <Field.Root className="text-left">
            <Field.Label>Pairing code</Field.Label>
            <Input
              className="w-full"
              id="pairing"
              name="pairing"
              autoComplete="off"
              placeholder="XXXX-XXXX-XXXX-XXXX"
            />
          </Field.Root>
          <Button block type="button" id="inspect">Review request</Button>
          <dl id="request"></dl>
          <Button block type="button" variant="prominent" id="approve" hidden>Approve device</Button>
          <Button block type="button" id="cancel-review" variant="clear">Cancel</Button>
        </details>
        <Button block type="button" variant="clear" id="logout">
          Sign out
        </Button>
        <p id="status" role="status"></p>
      </GlassPane>
      <footer>
        {installation?.support && <a href={installation.support} rel="noreferrer">Support</a>}
        {installation?.contact && <a href={"mailto:" + installation.contact}>Contact</a>}
        {installation?.privacy && <a href={installation.privacy} rel="noreferrer">Privacy</a>}
        {installation?.terms && <a href={installation.terms} rel="noreferrer">Terms</a>}
      </footer>
    </main>
  )
}
