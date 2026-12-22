/**
 * Linked Alpha's page: the owner's notes, newest first, and a form to create one. A `?note=` link from a chip or a
 * search result marks that note, with a form to rename it and the records in other apps that link to it.
 * @stability unstable
 * @since 0.0.1
 */

interface Note {
  readonly id: string
  readonly title: string
  readonly revision: number
}

interface Backlink {
  readonly source: { readonly app: string }
  readonly title: string
}

const form = document.querySelector<HTMLFormElement>("#create")!
const items = document.querySelector<HTMLUListElement>("#items")!
const status = document.querySelector<HTMLParagraphElement>("#status")!
const marked = new URLSearchParams(location.search).get("note")
const note = document.querySelector<HTMLElement>("#note")!
const rename = document.querySelector<HTMLFormElement>("#rename")!
const backlinks = document.querySelector<HTMLUListElement>("#backlinks")!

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

  if (!marked) return
  note.hidden = false

  const response = await fetch("/api/notes/" + marked + "/links")
  if (!response.ok) return backlinks.replaceChildren("Could not load the links to this note.")

  const { links } = await response.json() as { readonly links: ReadonlyArray<Backlink> }
  backlinks.replaceChildren(...links.map((link) => {
    const item = document.createElement("li")
    item.textContent = link.title + " in " + link.source.app

    return item
  }))
}

const send = (path: string, title: FormDataEntryValue | null) =>
  fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf": csrf },
    body: JSON.stringify({ title })
  })

form.addEventListener("submit", async (event) => {
  event.preventDefault()
  const response = await send("/api/notes", new FormData(form).get("title"))

  status.textContent = response.ok ? "Note created." : "Could not create the note. Try again."
  if (response.ok) form.reset()
  await load()
})

rename.addEventListener("submit", async (event) => {
  event.preventDefault()
  const response = await send("/api/notes/" + marked, new FormData(rename).get("title"))

  status.textContent = response.ok ? "Note renamed." : "Could not rename the note. Try again."
  if (response.ok) rename.reset()
  await load()
})

await load()
// The forms work from here on. Browser tests wait for it.
document.documentElement.dataset["ready"] = "true"
