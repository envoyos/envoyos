/**
 * Mounts the share controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { identity } from "@envoyos/react-host/IdentityMark"
import { ArrowUpRight, CloudUpload, Download, FileText, Link2, Link2Off, Send } from "@envoyos/ui/icons"

import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { Textarea } from "@envoyos/ui/textarea"

/**
 * Shared markup for live and preview sessions. Only the host binds requests.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ShareScreen() {
  const brand = identity?.apps.share

  return (
    <AccessPanel app="share">
      <fieldset id="controls" aria-label="Shared item">
        <h1 id="shared-title" tabIndex={-1}>{brand?.title ?? "Shared item"}</h1>
        <form id="redeem">
          <Link2 />
          <h1>{brand?.title ?? "Shared with you"}</h1>
          {brand?.description && <p>{brand.description}</p>}
          <label>
            Passphrase <span>If required</span>
            <Input id="passphrase" placeholder="Enter passphrase" type="password" autoComplete="off" maxLength={256} />
          </label>
          <Button type="submit" variant="primary">Open shared item</Button>
          {identity?.defaults?.invitationHint !== false && (
            <p>
              Invited as a guest?{" "}
              <a href="/login?app=share" target="_blank" rel="noopener noreferrer">
                Sign in <ArrowUpRight size={14} />
              </a>{" "}
              and return here.
            </p>
          )}
        </form>
        <p id="version" className="text-xs" hidden></p>
        <div id="file" hidden>
          <header>
            <FileText size={20} />
            <h1 id="name" tabIndex={-1}></h1>
            <a id="save" hidden>
              <Download size={16} />Download file
            </a>
          </header>
          <div id="media"></div>
          <p>Access can end at any time. Files you download stay on your device.</p>
        </div>
        <pre id="preview"></pre>
        <div id="attachments" className="grid gap-3 empty:hidden"></div>
        <form id="comment" hidden>
          <label>
            Comment for the owner
            <Textarea id="feedback" autoComplete="off" maxLength={4096} required />
          </label>
          <Button type="submit">
            <Send />Send comment
          </Button>
        </form>
        <form id="drop" hidden>
          <CloudUpload />
          <h1 tabIndex={-1}>Send a file</h1>
          <label>
            File to send<Input id="source" type="file" required />
          </label>
          <progress id="transfer" aria-label="File upload" hidden />
          <Button type="submit">
            <Send />
            <span id="send-label">Send file</span>
          </Button>
          <Button type="button" variant="ghost" id="discard" hidden>Discard unfinished upload</Button>
        </form>
        <Button variant="secondary" id="download" hidden>
          <Download />Download text
        </Button>
        <form id="upload" hidden>
          <label>
            Text to send<Textarea id="content" placeholder="Write a message…" maxLength={4096} required />
          </label>
          <Button type="submit">
            <Send />Send text
          </Button>
        </form>
        <Button type="button" variant="secondary" id="retry" hidden>Retry preview</Button>
      </fieldset>
      <Button type="button" variant="secondary" id="pause" className="mt-3 w-full" hidden>Pause upload</Button>
      <Button id="verify" type="button" variant="secondary" className="mt-3 w-full" hidden>Retry access check</Button>
      <section id="unavailable">
        <Link2Off />
        <h1 tabIndex={-1}>Link unavailable</h1>
      </section>
      <p role="status" id="message"></p>
    </AccessPanel>
  )
}
