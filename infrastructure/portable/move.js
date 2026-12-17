// Only the two staged origins serve this page. Never send the proof as a URL or a cookie.
const proof = location.hash.slice(1)
history.replaceState(null, "", location.pathname)
const form = document.querySelector("form")
const message = document.querySelector("#status")
const button = form.querySelector("button")
const consoleStep = location.pathname.endsWith("/confirm")

document.querySelector("#address").textContent = consoleStep
  ? "Switch to " + location.host + "? After the restart, sign in again and confirm in Settings within 15 minutes."
  : "Sign in as the owner to verify " + location.host + "."

form.hidden = !proof
form.querySelector("fieldset").hidden = consoleStep
form.querySelector("fieldset").disabled = consoleStep
if (consoleStep) button.textContent = "Switch to this address"
if (!proof) message.textContent = "Open a new link from Console Settings."

function waitForConsole(home, remaining = 60) {
  if (!remaining) {
    message.textContent = "Check Settings at the original address. If the switch succeeded, sign in at this Console."
    return
  }
  fetch("/index.html", { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000) }).then((response) => {
    if (!response.ok || response.headers.get("x-envoyos-pending")) throw new Error()
    try {
      sessionStorage.setItem("envoyos.domain.confirm", String(Date.now() + 900000))
    } catch {
      // With browser storage disabled, Settings remains reachable from the Console sidebar.
    }
    location.replace("https://" + home + "/auth?destination=console")
  }).catch(() => setTimeout(() => waitForConsole(home, remaining - 1), 2000))
}

form.addEventListener("submit", (event) => {
  event.preventDefault()
  button.disabled = true
  message.textContent = "Checking…"
  fetch("/identity/domain", {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), proof })
  }).then((response) => {
    if (!response.ok) throw new Error()
    return response.json()
  }).then((result) => {
    form.reset()
    form.hidden = true
    if (!consoleStep) {
      location.replace("https://" + result.host + "/_envoyos/confirm#" + result.proof)
      return
    }
    message.textContent =
      "Connecting Console… If this takes more than a few minutes, check Settings at the original address."
    setTimeout(() => waitForConsole(result.home), 4000)
  }).catch(() => {
    button.disabled = false
    message.textContent =
      "Couldn’t verify this request. Check your credentials or open a new link from the original Console."
  })
})
