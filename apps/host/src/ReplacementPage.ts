/**
 * The recovery installer must work before the workspace, DNS or web image exists.
 * @stability unstable
 * @since 0.0.1
 */
import { minimumPasswordLength } from "@envoyos/protocol/Identity"

/**
 * The recovery page markup.
 * @internal
 */
export const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Recover EnvoyOS</title>
<link rel="stylesheet" href="/recover.css">
<script defer src="/recover.js"></script>
</head>
<body><main>
<header>EnvoyOS &nbsp; / &nbsp; Host recovery</header>
<h1 id="heading" tabindex="-1">Recover your workspace</h1>
<form id="inspect" autocomplete="off">
  <p>Use a kit you downloaded from Console. This step reads the off-site backups and leaves your installation unchanged.</p>
  <label>Encrypted recovery kit<input required type="file" id="kit"></label>
  <label>Kit passphrase<input required type="password" id="passphrase" autocomplete="off"></label>
  <button>Find recovery points</button>
</form>
<form id="restore" hidden autocomplete="off">
  <p id="version"></p>
  <label>Recovery point<select required id="points"></select></label>
  <div class="panel">
    <strong id="gap"></strong>
    <p id="size"></p>
    <p>App versions and release digests</p>
    <ul id="apps"></ul>
    <details><summary>Snapshot ID</summary><code id="snapshot"></code></details>
  </div>
  <h2>Replace owner access</h2>
  <p>Old credentials and sessions will stop working on this host.</p>
  <label>New username<input required id="username" autocomplete="username" pattern="[a-zA-Z0-9][a-zA-Z0-9._\\-]{2,31}" title="Use 3 to 32 letters, digits, dots, underscores or hyphens. Start with a letter or digit."></label>
  <label>New password, ${minimumPasswordLength} to 128 characters<input required minlength="${minimumPasswordLength}" maxlength="128" type="password" id="password" autocomplete="new-password"></label>
  <label>Confirm password<input required type="password" id="confirm" autocomplete="new-password"></label>
  <label><span id="address-label"></span><input required id="address" autocapitalize="none" spellcheck="false"></label>
  <label class="choice"><input type="checkbox" required id="fenced">I stopped the old server and workers, or confirmed they can no longer start.</label>
  <label class="choice"><input type="checkbox" required id="cutover">I accept the data loss shown above and authorize starting the verified replacement.</label>
  <button>Restore and start EnvoyOS</button>
</form>
<p id="progress" role="status"></p>
<p id="error" role="alert"></p>
</main></body></html>`

/**
 * The recovery page styles.
 * @internal
 */
export const stylesheet = `
:root{color-scheme:light dark;font:16px/1.5 system-ui,sans-serif;background:light-dark(#f5f6fa,#141622);color:light-dark(#191c2a,#ededf4)}
body{margin:0;padding:clamp(12px,5vw,64px) 12px}
main{box-sizing:border-box;max-width:36rem;margin:auto;padding:clamp(18px,5vw,36px);border:1px solid #8883;border-radius:20px;background:light-dark(white,#202331);overflow-wrap:anywhere}
header{font-size:.85rem;font-weight:600;color:light-dark(#45479e,#bbbfff)}
h1{font-size:1.65rem;line-height:1.25;letter-spacing:-.04em}h2{font-size:1.2rem;margin-top:1.5em}
p{margin:.65em 0}label{display:block;margin-top:1.1em;font-weight:550}
input,select,button{box-sizing:border-box;display:block;background:transparent;color:inherit;width:100%;min-height:44px;font:inherit;border:1px solid #8889;border-radius:10px;padding:8px 10px;margin-top:.4em}
button{background:#5356c9;color:white;border:none;cursor:pointer;margin-top:1.5em;font-weight:600}
button:disabled{opacity:.65;cursor:wait}
.choice{display:flex;align-items:flex-start;gap:.75em;font-weight:400}
.choice input{min-height:0;width:1.25rem;height:1.25rem;margin:.2em 0;flex-shrink:0}
.panel{margin-top:1em;padding:1em;border-radius:10px;background:#8881;font-size:.92rem}
ul{padding-left:1.25em}code{font-size:.8rem}
#error{color:light-dark(#ab1825,#ffa5ae)}:empty:is(#progress,#error){display:none}
`

/**
 * The recovery page script.
 * @internal
 */
export const script = `
"use strict"
const node = id => document.getElementById(id)
const proof = location.hash.slice(1)
history.replaceState(null, "", "/")
const progress = node("progress")
const error = node("error")
const heading = node("heading")
const points = node("points")
let preview

function changePoint() {
  const row = preview.points.find(item => item.id === points.value)
  const at = new Date(row.at)
  node("gap").textContent = "Changes after " + at.toLocaleString() + " will be lost."
  node("size").textContent = row.bytes.toLocaleString() + " file bytes. Only points that match this kit are shown."
  node("snapshot").textContent = row.id
  node("apps").replaceChildren(...row.apps.map(app => {
    const item = document.createElement("li")
    item.textContent = app.slug + (app.version ? " " + app.version : "") + " (" + app.digest + ")"
    return item
  }))
  if (!row.apps.length) node("apps").textContent = "No installed apps"
}
points.onchange = changePoint

function post(form, body, success) {
  const submitting = form.id === "restore"
  for (const field of form.elements) field.disabled = true
  error.textContent = ""
  progress.textContent = submitting ? "Restoring and verifying the workspace. Leave the terminal open." : "Checking the kit and off-site backups…"
  fetch("/" + form.id, {
    method: "POST", body, headers: { Authorization: "Bearer " + proof }, credentials: "omit", redirect: "error"
  }).then(response => response.json().then(result => {
    progress.textContent = ""
    if (response.ok) success(result)
    else {
      error.textContent = result.message
      if (response.status === 400 || response.status === 409) {
        for (const field of form.elements) field.disabled = false
      }
    }
  })).catch(() => {
    progress.textContent = ""
    error.textContent = "Connection lost. Check the installer terminal before retrying."
  })
}

node("inspect").onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const body = new Blob([node("passphrase").value, "\\n", node("kit").files[0]])
  node("passphrase").value = ""
  post(form, body, result => {
    preview = result
    form.hidden = true
    heading.textContent = "Review recovery"
    node("version").textContent = result.address + " runs EnvoyOS " + result.version
    node("address-label").textContent = "Type " + result.address + " to confirm"
    for (const point of result.points) points.add(new Option(new Date(point.at).toLocaleString() + " (" + point.id.slice(0,12) + ")", point.id))
    changePoint()
    node("restore").hidden = false
    heading.focus()
  })
}

node("restore").onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const request = { snapshot: points.value, address: node("address").value, username: node("username").value,
    password: node("password").value, confirm: node("confirm").value,
    fenced: node("fenced").checked, cutover: node("cutover").checked }
  node("password").value = node("confirm").value = ""
  post(form, JSON.stringify(request), () => {
    form.hidden = true
    heading.textContent = "Workspace restored"
    heading.focus()
    progress.textContent = "Keep the original host offline. Verify DNS and HTTPS for " + preview.address +
      ". Sign in with your new password, generate new recovery codes and check your files. Repair apps and reconnect providers individually. Export a fresh kit and take a backup."
  })
}
if (!proof) {
  node("inspect").hidden = true
  error.textContent = "Open the full private link printed in the installer terminal."
}
`
