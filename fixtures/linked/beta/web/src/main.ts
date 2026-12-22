/**
 * Linked Beta's page: create a note in Linked Alpha, see each link as a chip and the note events received, and share
 * text through Home.
 * @stability unstable
 * @since 0.0.1
 */

interface Chip {
  readonly state: "ok" | "missing" | "denied" | "unavailable"
  readonly title?: string
  readonly url?: string
  readonly app: { readonly name: string }
}

interface Received {
  readonly event: string
  readonly title: string
  readonly revision: number
}

interface Page {
  readonly links: ReadonlyArray<{ readonly id: string; readonly reference: string }>
  readonly chips: ReadonlyArray<Chip>
  readonly received: ReadonlyArray<Received>
}

const labels = {
  missing: "Note not found",
  denied: "No longer allowed",
  unavailable: "Linked Alpha is not answering"
}

const form = document.querySelector<HTMLFormElement>("#create")!
const share = document.querySelector<HTMLFormElement>("#share")!
const items = document.querySelector<HTMLUListElement>("#items")!
const status = document.querySelector<HTMLParagraphElement>("#status")!
const events = document.createElement("ul")
events.id = "received"
events.setAttribute("aria-label", "Events received")
items.after(events)

const session = await fetch("/auth/session")
if (session.status === 401) location.replace("/auth/login")
const { csrf } = await session.json() as { readonly csrf: string }

const chip = (reference: string, found: Chip | undefined) => {
  const item = document.createElement("li")
  item.dataset["reference"] = reference

  if (found?.state === "ok") {
    const link = document.createElement("a")
    link.href = found.url ?? "#"
    link.textContent = found.title ?? reference
    item.append(found.app.name + ": ", link)
  } else {
    item.textContent = found ? labels[found.state] : "Could not show this link"
  }

  return item
}

const load = async () => {
  const page = await (await fetch("/api/links")).json() as Page

  items.replaceChildren(...page.links.map((link, index) => chip(link.reference, page.chips[index])))
  events.replaceChildren(...page.received.map((received) => {
    const item = document.createElement("li")
    item.textContent = "Updated: " + received.title + ", revision " + received.revision

    return item
  }))
}

form.addEventListener("submit", async (event) => {
  event.preventDefault()
  const data = new FormData(form)
  status.textContent = "Creating the note in Linked Alpha…"
  const response = await fetch("/api/links", {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf": csrf },
    body: JSON.stringify({ title: data.get("title"), ...data.has("hold") ? { hold: 10000 } : {} })
  })
  const refusal = response.status === 409 ? await response.json() as { readonly reason: string } : undefined

  status.textContent = response.status === 200
    ? "Linked a new note."
    : response.status === 202
    ? "Linked Alpha is still working on it. Reload in a moment."
    : refusal?.reason === "Denied"
    ? "No longer allowed. Check the connection in Console."
    : "Could not create the note in Linked Alpha."
  if (response.ok) form.reset()
  await load()
})

share.addEventListener("submit", async (event) => {
  event.preventDefault()
  const response = await fetch("/api/share", {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf": csrf },
    body: JSON.stringify({ text: new FormData(share).get("text") })
  })
  if (!response.ok) {
    status.textContent = "Could not share the text. Try again."
    return
  }

  const { url } = await response.json() as { readonly url: string }
  location.assign(url)
})

await load()
// The forms work from here on. Browser tests wait for it.
document.documentElement.dataset["ready"] = "true"
