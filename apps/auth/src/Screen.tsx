/**
 * Mounts the auth controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/ui/access-panel"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"

/**
 * Shared markup for the live host and the isolated catalog. Only the host binds requests.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Screen() {
  return (
    <AccessPanel title="Sign in to EnvoyOS">
      <section id="invitation-proof" hidden>
        <h2>Verify invitation</h2>
        <Button variant="secondary" id="send-proof">Email me a code</Button>
        <label>
          Eight-digit code
          <Input id="proof" autoComplete="one-time-code" inputMode="numeric" maxLength={8} />
        </label>
        <Button variant="secondary" id="check-proof">Verify code</Button>
      </section>
      <section id="review" hidden>
        <h2>Revoke access?</h2>
        <p id="target"></p>
        <Button id="revoke" variant="danger">Revoke access</Button>
      </section>
      <div id="passkeys">
        <Button variant="primary" id="login" data-mode="login">Sign in</Button>
        <details id="setup-options">
          <summary>Set up or recover access</summary>
          <label>
            Enrollment secret, invitation or recovery code
            <Input id="secret" type="password" autoComplete="off" maxLength={512} spellCheck={false} />
          </label>
          <Button variant="secondary" data-mode="bootstrap">Enroll owner</Button>
          <Button variant="secondary" data-mode="guest">Accept invitation</Button>
          <Button variant="secondary" id="claim">Use an existing guest account</Button>
          <Button variant="secondary" data-mode="recover">Recover account</Button>
        </details>
        <details id="passkeys-options">
          <summary>Manage owner access</summary>
          <p>Sign in again first if your last verification has expired.</p>
          <Button variant="secondary" data-mode="add">Add passkey</Button>
          <Button variant="secondary" data-mode="codes">Replace recovery codes</Button>
        </details>
      </div>
      <p id="status" role="status"></p>
      <section id="backup" hidden>
        <h2>Save your recovery codes offline</h2>
        <p>These appear once. Using one invalidates all remaining codes.</p>
        <pre id="codes"></pre>
        <Button variant="primary" id="continue">Continue</Button>
      </section>
      <details id="pairing-options">
        <summary>Pair a device</summary>
        <label>
          Pairing code
          <Input id="pairing" autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX" />
        </label>
        <Button variant="secondary" id="inspect">Review request</Button>
        <pre id="request"></pre>
        <Button variant="secondary" id="approve" hidden>Approve device</Button>
      </details>
      <Button variant="ghost" id="logout">Sign out</Button>
    </AccessPanel>
  )
}
