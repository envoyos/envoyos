/**
 * Share-host page for explicit recipient redemption.
 *
 * @stability unstable
 * @since 0.0.1
 */
/**
 * Styles for the standalone share viewer.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const viewerStyle = `
  :root { color-scheme: light dark; font: 16px/1.5 system-ui; }
  main { max-width: 34rem; margin: 12vh auto; padding: 1rem; }
  h1 { font-size: 1.6rem; margin: .25rem 0 1.5rem; }
  label, small { display: block; }
  input, textarea, button { font: inherit; padding: .6rem .9rem; border-radius: .45rem; border: 1px solid GrayText; }
  input, textarea { width: 100%; box-sizing: border-box; margin: .4rem 0 1rem; }
  button { cursor: pointer; }
  button:disabled { cursor: wait; }
  img, audio, video { max-width: 100%; }
  pre { overflow-wrap: anywhere; white-space: pre-wrap; }
`

/**
 * HTML shell for redeeming a share on the isolated viewer host.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const viewerPage = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Shared item · EnvoyOS</title>
<style>${viewerStyle}</style>
<main>
  <small>EnvoyOS</small>
  <h1>Shared item</h1>
  <fieldset id="controls">
    <legend>Access</legend>
    <form id="redeem">
      <p>Invited by name? <a href="/login?app=share" target="_blank" rel="noopener noreferrer">Sign in</a> and return to this tab.</p>
      <label>Passphrase, if required<input id="passphrase" type="password" autocomplete="off" maxlength="256"></label>
      <button>Open shared item</button>
    </form>
    <pre id="preview"></pre>
    <div id="file" hidden>
      <p id="name"></p>
      <div id="media"></div>
      <a id="save" hidden>Download file</a>
    </div>
    <form id="drop" hidden>
      <label>File to send<input id="source" type="file" required></label>
      <button>Send file</button>
      <button type="button" id="discard" hidden>Discard unfinished upload</button>
    </form>
    <button id="download" hidden>Download text</button>
    <form id="upload" hidden>
      <label>Text to send<textarea id="content" maxlength="4096" required></textarea></label>
      <button>Send text</button>
    </form>
  </fieldset>
  <p role="status" id="message"></p>
</main>
<script src="/browser.js" type="module"></script>
</html>`
