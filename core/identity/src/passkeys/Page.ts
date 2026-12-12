/**
 * Authentication page served on the trusted identity host.
 *
 * @stability unstable
 * @since 0.0.1
 */
/**
 * HTML shell served on the authentication host.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const authPage = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Sign in · EnvoyOS</title>
<style>
:root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif }
main { max-width: 34rem; margin: 7vh auto; padding: 1rem }
h1 { font-size: 1.6rem; letter-spacing: -.04em }
input,button { font: inherit; padding: .55rem .8rem; border-radius: .45rem; border: 1px solid #8888 }
input { display: block; width: 100%; box-sizing: border-box; margin: .5rem 0 1rem }
button { margin: .2rem .1rem .2rem 0; cursor: pointer }
button:disabled { cursor: progress }
#login, #continue { background: #2354be; color: white }
details, section { margin: 1.3rem 0 }
summary { cursor: pointer; margin-bottom: 1rem; font-weight: 600 }
pre { overflow-wrap: anywhere; white-space: pre-wrap }
</style>
</head>
<body>
<main>
<h1>Sign in to EnvoyOS</h1>
<section id="invitation-proof" hidden>
<h2>Verify invitation</h2>
<button id="send-proof">Email me a code</button>
<label>Eight-digit code
<input id="proof" autocomplete="one-time-code" inputmode="numeric" maxlength="8"></label>
<button id="check-proof">Verify code</button>
</section>
<div id="passkeys">
<button id="login" data-mode="login">Sign in</button>
<details>
<summary>Set up or recover access</summary>
<label>Enrollment secret, invitation or recovery code
<input id="secret" type="password" autocomplete="off" maxlength="512" spellcheck="false"></label>
<button data-mode="bootstrap">Enroll owner</button>
<button data-mode="guest">Accept invitation</button>
<button id="claim">Use an existing guest account</button>
<button data-mode="recover">Recover account</button>
</details>
<details>
<summary>Manage owner access</summary>
<p>Sign in again first if your last verification has expired.</p>
<button data-mode="add">Add passkey</button>
<button data-mode="codes">Replace recovery codes</button>
</details>
</div>
<p id="status" role="status"></p>
<section id="backup" hidden>
<h2>Save your recovery codes offline</h2>
<p>These appear once. Using one invalidates all remaining codes.</p>
<pre id="codes"></pre>
<button id="continue">Continue</button>
</section>
<details>
<summary>Pair a device</summary>
<label>Pairing code
<input id="pairing" autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX"></label>
<button id="inspect">Review request</button>
<pre id="request"></pre>
<button id="approve" hidden>Approve device</button>
</details>
<button id="logout">Sign out</button>

</main>
<script type="module" src="/browser.js"></script>
</body></html>`
