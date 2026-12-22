/**
 * Linked Alpha's page: the owner's notes, newest first, and a form to create one. A `?note=` link from a chip or a
 * search result marks that note.
 * @stability unstable
 * @since 0.0.1
 */

interface Note {
  readonly id: string
  readonly title: string
  readonly revision: number
}

const form = document.querySelector<HTMLFormElement>("#create")!
const items = document.querySelector<HTMLUListElement>("#items")!
const status = document.querySelector<HTMLParagraphElement>("#status")!
const marked = new URLSearchParams(location.search).get("note")

const session = await fetch("/auth/session")
if (session.status === 401) location.replace("/auth/login")
const { csrf } = await session.json() as { readonly csrf: string }

const load = async () => {
  const { notes } = await (await fetch("/api/notes")).json() as { readonly notes: ReadonlyArray<Note> }

  items.replaceChildren(...notes.map((note) => {
    const item = document.createElement("li")
    item.textContent = note.title
    item.dataset["note"] = note.id
    if (note.id === marked) item.setAttribute("aria-current", "true")

    return item
  }))
}

form.addEventListener("submit", async (event) => {
  event.preventDefault()
  const title = new FormData(form).get("title")
  const response = await fetch("/api/notes", {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf": csrf },
    body: JSON.stringify({ title })
  })

  status.textContent = response.ok ? "Note created." : "Could not create the note. Try again."
  if (response.ok) form.reset()
  await load()
})

await load()
