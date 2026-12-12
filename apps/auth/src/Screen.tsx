/**
 * Mounts the auth controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { Button, Input, Panel } from "@envoyos/ui/Controls"
import "@envoyos/ui/styles.css"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

/**
 * Attach the stable DOM used by the ceremony.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function mount() {
  const root = createRoot(document.getElementById("root")!)

  flushSync(() =>
    root.render(
      <Panel title="Sign in to EnvoyOS">
        <section id="invitation-proof" hidden>
          <h2>Verify invitation</h2>
          <Button id="send-proof">Email me a code</Button>
          <label>
            Eight-digit code
            <Input id="proof" autoComplete="one-time-code" inputMode="numeric" maxLength={8} />
          </label>
          <Button id="check-proof">Verify code</Button>
        </section>
        <section id="review" hidden>
          <h2>Revoke access?</h2>
          <p id="target"></p>
          <Button id="revoke" variant="danger">Revoke access</Button>
        </section>
        <div id="passkeys">
          <Button variant="primary" id="login" data-mode="login">Sign in</Button>
          <details>
            <summary>Set up or recover access</summary>
            <label>
              Enrollment secret, invitation or recovery code
              <Input id="secret" type="password" autoComplete="off" maxLength={512} spellCheck={false} />
            </label>
            <Button data-mode="bootstrap">Enroll owner</Button>
            <Button data-mode="guest">Accept invitation</Button>
            <Button id="claim">Use an existing guest account</Button>
            <Button data-mode="recover">Recover account</Button>
          </details>
          <details>
            <summary>Manage owner access</summary>
            <p>Sign in again first if your last verification has expired.</p>
            <Button data-mode="add">Add passkey</Button>
            <Button data-mode="codes">Replace recovery codes</Button>
          </details>
        </div>
        <p id="status" role="status"></p>
        <section id="backup" hidden>
          <h2>Save your recovery codes offline</h2>
          <p>These appear once. Using one invalidates all remaining codes.</p>
          <pre id="codes"></pre>
          <Button variant="primary" id="continue">Continue</Button>
        </section>
        <details>
          <summary>Pair a device</summary>
          <label>
            Pairing code
            <Input id="pairing" autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX" />
          </label>
          <Button id="inspect">Review request</Button>
          <pre id="request"></pre>
          <Button id="approve" hidden>Approve device</Button>
        </details>
        <Button id="logout">Sign out</Button>
      </Panel>
    )
  )
}
