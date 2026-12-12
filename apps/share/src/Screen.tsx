/**
 * Mounts the share controls before binding the browser ceremony.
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
      <Panel title="Shared item">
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
          <Button id="download" hidden>Download text</Button>
          <form id="upload" hidden>
            <label>
              Text to send<textarea id="content" maxLength={4096} required></textarea>
            </label>
            <Button type="submit">Send text</Button>
          </form>
        </fieldset>
        <p role="status" id="message"></p>
      </Panel>
    )
  )
}
