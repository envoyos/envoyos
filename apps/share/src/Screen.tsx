/**
 * Mounts the share controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/ui/access-panel"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { Textarea } from "@envoyos/ui/textarea"

/**
 * Shared markup for the live host and the isolated catalog. Only the host binds requests.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Screen() {
  return (
    <AccessPanel title="Shared item">
      <fieldset id="controls">
        <legend>Access</legend>
        <form id="redeem">
          <p>
            Invited by name? <a href="/login?app=share" target="_blank" rel="noopener noreferrer">Sign in</a>{" "}
            and return to this tab.
          </p>
          <label>
            Passphrase, if required<Input id="passphrase" type="password" autoComplete="off" maxLength={256} />
          </label>
          <Button type="submit" variant="primary">Open shared item</Button>
        </form>
        <pre id="preview"></pre>
        <div id="file" hidden>
          <p id="name"></p>
          <div id="media"></div>
          <a id="save" hidden>Download file</a>
        </div>
        <form id="drop" hidden>
          <label>
            File to send<Input id="source" type="file" required />
          </label>
          <Button type="submit">Send file</Button>
          <Button type="button" id="discard" hidden>Discard unfinished upload</Button>
        </form>
        <Button variant="secondary" id="download" hidden>Download text</Button>
        <form id="upload" hidden>
          <label>
            Text to send<Textarea id="content" maxLength={4096} required />
          </label>
          <Button type="submit">Send text</Button>
        </form>
      </fieldset>
      <p role="status" id="message"></p>
    </AccessPanel>
  )
}
