/**
 * Display public metadata only after the link has been redeemed.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + (bytes === 1 ? " byte" : " bytes")

  const scale = Math.min(4, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = (bytes / 1024 ** scale).toLocaleString(undefined, { maximumFractionDigits: 1 })

  return value + " " + ["bytes", "KB", "MB", "GB", "TB"][scale]
}

/** The server's buffered scan limit, `processingLimit` in `@envoyos/storage/Contract`. @internal */
export const scanLimit = 16 * 1024 ** 2

/** @internal */
export function uploadFailure(code: string | undefined) {
  if (code === "PayloadTooLarge") return "This file is larger than the 16 MiB scan limit."

  return "Upload failed. Check your link and file, then try again."
}

/** @internal */
export function showFileInfo(file: { name: string; bytes: number }, download?: string) {
  document.getElementById("name")!.textContent = file.name
  document.getElementById("meta")!.textContent = fileSize(file.bytes)
  document.getElementById("reader")!.hidden = false

  if (download) {
    const save = document.querySelector<HTMLAnchorElement>("#save")!

    save.href = download
    save.download = file.name
    save.hidden = false
  }
}

/** @internal */
export function showCollection(entries: ReadonlyArray<{ name: string; href: string }>, download: boolean) {
  const reader = document.getElementById("reader")!
  const list = document.getElementById("collection")!
  const row = list.firstElementChild!

  reader.hidden = false
  reader.toggleAttribute("data-collection", true)
  reader.toggleAttribute("data-open", !download)
  document.getElementById("name")!.textContent = "Shared collection"
  document.getElementById("meta")!.textContent = entries.length === 1 ? "1 file" : entries.length + " files"
  document.getElementById("empty")!.hidden = entries.length !== 0
  list.hidden = entries.length === 0

  list.replaceChildren(...entries.map(({ name, href }) => {
    const item = row.cloneNode(true) as HTMLLIElement
    const link = item.querySelector("a")!

    link.href = href
    link.querySelector("span")!.textContent = name

    if (download) link.download = name

    return item
  }))
}

/** @internal */
export function showMedia(
  container: HTMLElement,
  file: { name: string; mediaType: string },
  url: string,
  signal: AbortSignal
) {
  const unavailable = "Preview unavailable for this file."
  let element: HTMLImageElement | HTMLMediaElement

  if (/^image\/(png|jpeg|gif|webp|avif)$/.test(file.mediaType)) {
    const image = document.createElement("img")
    image.alt = file.name
    element = image
  } else if (/^(audio|video)\//.test(file.mediaType)) {
    const player = document.createElement(file.mediaType.startsWith("audio/") ? "audio" : "video")
    player.controls = true
    player.setAttribute("aria-label", file.name)
    element = player
  } else {
    container.textContent = unavailable
    return
  }

  element.addEventListener("error", () => {
    // A live share can replace the player while its previous request is still in flight.
    if (container.contains(element)) container.textContent = unavailable
  }, { signal, once: true })

  element.src = url
  container.append(element)
}
