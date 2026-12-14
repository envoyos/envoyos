/**
 * Mounts the auth controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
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
      <div className="lock-content">
        <Glass
          aria-hidden="true"
          className="lock-sheet"
          radius={28}
          bevel={10}
          blur={28}
          tint="var(--sheet-tint)"
          fallback="var(--color-popover)"
        />
        <section id="invitation-proof" hidden>
          <AccountSymbol name="mail" />
          <h1>Verify invitation</h1>
          <button type="button" id="send-proof">Email me a code</button>
          <label>
            Eight-digit code
            <input id="proof" autoComplete="one-time-code" inputMode="numeric" maxLength={8} />
          </label>
          <button type="button" id="check-proof">Verify code</button>
        </section>
        <section id="review" hidden>
          <AccountSymbol name="alert" />
          <h1>Revoke access?</h1>
          <p id="target"></p>
          <button type="button" id="revoke" data-destructive>Revoke access</button>
        </section>
        <div id="passkeys">
          <div id="welcome">
            <div className="lock-avatar" aria-hidden="true">
              {avatar ? <img alt="" src={avatar} /> : (
                <svg viewBox="0 0 64 64" fill="currentColor">
                  <circle cx="32" cy="23" r="11" />
                  <path d="M9 59c0-13 10-20 23-20s23 7 23 20v5H9Z" />
                </svg>
              )}
            </div>
            <h1>{brand?.title ?? workspace ?? "Welcome"}</h1>
            {brand?.description && <p>{brand.description}</p>}
            <Glass className="unlock-control" tint="rgba(255,255,255,.19)" radius={22} bevel={7}>
              <button type="button" id="login" data-mode="login">
                <AccountSymbol name="fingerprint" />Sign in with passkey
              </button>
            </Glass>
            <MoreOptions />
          </div>
          <div id="account" hidden>
            <h1>{brand?.name ?? "Account"}</h1>
            <p>Security and access</p>
          </div>
          <details name="access" id="setup-options">
            <summary>
              <AccountSymbol name="key" size={17} />
              <span>
                Set up or recover access<small>Invitations, enrollment and recovery</small>
              </span>
              <AccountSymbol name="right" size={15} />
            </summary>
            <label>
              Enrollment secret, invitation or recovery code
              <input id="secret" type="password" autoComplete="off" maxLength={512} spellCheck={false} />
            </label>
            <OwnerProfile />
            <button type="button" data-mode="guest">
              <AccountSymbol name="mail" />Accept invitation
            </button>
            <button type="button" data-quiet id="claim">Use an existing guest account</button>
            <button type="button" data-mode="recover">
              <AccountSymbol name="key" />Recover account
            </button>
          </details>
          <details name="access" id="passkeys-options">
            <summary>
              <AccountSymbol name="shield" size={17} />
              <span>
                Manage owner access<small>Passkeys and recovery codes</small>
              </span>
              <AccountSymbol name="right" size={15} />
            </summary>
            <button type="button" data-quiet data-mode="login">
              <AccountSymbol name="fingerprint" />Verify with passkey
            </button>
            <button type="button" data-mode="add">Add passkey</button>
            <button type="button" data-mode="codes">Replace recovery codes</button>
          </details>
        </div>
        <section id="backup" hidden>
          <AccountSymbol name="key" />
          <h1>Save your recovery codes</h1>
          <p>Store them offline. These appear once. Using one invalidates all remaining codes.</p>
          <pre id="codes"></pre>
          <button type="button" data-prominent id="continue">Continue</button>
        </section>
        <details name="access" id="pairing-options">
          <summary>
            <AccountSymbol name="laptop" size={17} />
            <span>
              Pair a device<small>Connect a new device with a code</small>
            </span>
            <AccountSymbol name="right" size={15} />
          </summary>
          <label>
            Pairing code
            <input id="pairing" autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX" />
          </label>
          <button type="button" id="inspect">Review request</button>
          <dl id="request"></dl>
          <button type="button" data-prominent id="approve" hidden>Approve device</button>
          <button type="button" id="cancel-review" data-quiet>Cancel</button>
        </details>
        <button type="button" data-quiet id="logout">
          Sign out
        </button>
        <p id="status" role="status"></p>
      </div>
      <footer>
        {installation?.support && <a href={installation.support} rel="noreferrer">Support</a>}
        {installation?.contact && <a href={"mailto:" + installation.contact}>Contact</a>}
        {installation?.privacy && <a href={installation.privacy} rel="noreferrer">Privacy</a>}
        {installation?.terms && <a href={installation.terms} rel="noreferrer">Terms</a>}
      </footer>
    </main>
  )
}
