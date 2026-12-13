// What is done in X's interface: clicks on buttons, links, menu items and tabs (with the post they were on), keyboard
// shortcuts, video playing, and the tab gaining or losing focus. Never on private pages (messages, settings, sign-in
// flows), never what is typed, and never what is copied.
import { isPrivatePage } from "@envoyos/tide-x/Pages"
import type { PageRecord } from "../capture/PageRecord.ts"
import { authorOf, POST, postIdOf } from "../shared/PostDom.ts"

type UiRecord = Extract<PageRecord, { readonly kind: "ui" }>

const CLICKABLE =
  "a[href], button, [role='button'], [role='menuitem'], [role='tab'], [role='link'], [role='option'], [data-testid]"

// The same text collapsed and cut, or nothing when empty.
const clip = (value: string | null | undefined, max: number) => {
  const text = (value ?? "").replace(/\s+/g, " ").trim()
  return text === "" ? undefined : text.slice(0, max)
}

// Optional fields are left out rather than set to `undefined`, as the record's schema expects.
type Present<A> =
  & { [K in keyof A as undefined extends A[K] ? never : K]: A[K] }
  & {
    [K in keyof A as undefined extends A[K] ? K : never]?: Exclude<A[K], undefined>
  }
const present = <A extends object>(value: A): Present<A> =>
  Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as Present<A>

const postOf = (element: Element | null | undefined): UiRecord["post"] => {
  const article = element?.closest(POST)
  if (article === null || article === undefined) return undefined
  const id = postIdOf(article)
  if (id === undefined) return undefined
  return present({ id, author: authorOf(article) })
}

/** What a click landed on, described the way X labels it. */
const targetOf = (element: Element, location: Location) => {
  const target = element.closest(CLICKABLE)
  if (target === null) return undefined
  const href = target.getAttribute("href")
  return present({
    testId: target.getAttribute("data-testid") ?? target.querySelector("[data-testid]")?.getAttribute("data-testid") ??
      undefined,
    role: target.getAttribute("role") ?? target.tagName.toLowerCase(),
    label: clip(target.getAttribute("aria-label"), 140),
    text: clip((target as HTMLElement).innerText, 100),
    href: href === null ? undefined : new URL(href, location.href).href
  })
}

/** The action a click names: a menu item by its text, else X's test id, else a link's kind or the role and label. */
export const actionOf = (target: NonNullable<UiRecord["target"]>, inMenu: boolean, host: string): string => {
  if (inMenu) return `menu:${target.text ?? target.label ?? target.testId ?? "?"}`
  if (target.testId !== undefined) return target.testId
  if (target.role === "a" || target.role === "link") {
    return target.href !== undefined && new URL(target.href).host !== host ? "link:external" : "link:internal"
  }
  return `${target.role ?? "?"}:${target.label ?? target.text ?? "?"}`
}

/** Watches `document` for what is done in X's interface, handing each record to `emit`. */
export const watchInterface = (document: Document, emit: (record: UiRecord) => void, signal?: AbortSignal) => {
  const options = signal ? { signal } : {}
  const location = document.location
  const isPrivate = () => isPrivatePage(location.pathname)
  const record = (fields: Omit<UiRecord, "kind" | "at" | "pageUrl">) =>
    emit({ kind: "ui", at: Date.now(), pageUrl: location.href, ...fields })
  // Menus ("⋯", share) open outside the post: the post that opened the last one is the one their items act on.
  let menuPost: UiRecord["post"]

  document.addEventListener("click", (event) => {
    if (isPrivate() || !(event.target instanceof Element)) return
    const target = targetOf(event.target, location)
    if (target === undefined) return
    const inMenu = event.target.closest("[role='menu'], [data-testid='Dropdown']") !== null
    const post = postOf(event.target) ?? (inMenu ? menuPost : undefined)
    if (target.testId === "caret" || target.testId === "share" || /share/i.test(target.label ?? "")) menuPost = post
    record(present({ action: actionOf(target, inMenu, location.host), target, post }))
  }, { capture: true, ...options })

  document.addEventListener("keydown", (event) => {
    if (isPrivate() || event.repeat) return
    const typing = event.target instanceof Element &&
      event.target.closest("input, textarea, [contenteditable='true'], [role='textbox']") !== null
    const submit = typing && event.key === "Enter" && (event.metaKey || event.ctrlKey)
    if (typing && !submit) return
    if (!typing && event.key.length !== 1 && !["Enter", "Escape"].includes(event.key)) return
    record(present({ action: submit ? "key:submit" : `key:${event.key}`, post: postOf(document.activeElement) }))
  }, { capture: true, ...options })

  for (const type of ["play", "pause", "ended"]) {
    document.addEventListener(type, (event) => {
      if (isPrivate() || !(event.target instanceof HTMLMediaElement)) return
      const video = event.target
      record(present({
        action: `video:${type}`,
        post: postOf(video),
        positionS: Math.round(video.currentTime),
        durationS: Number.isFinite(video.duration) ? Math.round(video.duration) : undefined
      }))
    }, { capture: true, ...options })
  }

  const focus = (state: string) => record({ action: `tab:${state}` })
  document.addEventListener("visibilitychange", () => focus(document.visibilityState), options)
  document.defaultView?.addEventListener("focus", () => focus("focus"), options)
  document.defaultView?.addEventListener("blur", () => focus("blur"), options)
}

/** The handle of the X account signed in, from the page's own profile link. */
export const viewerHandleOf = (document: Document): string | undefined =>
  document.querySelector("a[data-testid='AppTabBar_Profile_Link']")?.getAttribute("href")?.match(
    /^\/([A-Za-z0-9_]{1,15})$/
  )?.[1]
