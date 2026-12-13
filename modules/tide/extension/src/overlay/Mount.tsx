import type { XPostId } from "@envoyos/tide-domain/Ids"
import { PersonBadges } from "@envoyos/tide-ui/tide/overlay/person-badges"
import { isPrivatePage, pageKindOf } from "@envoyos/tide-x/Pages"
import { createElement, type ReactNode } from "react"
import { ask } from "../shared/Messages.ts"
import type { View } from "../shared/Overlay.ts"
import { authorOf } from "../shared/PostDom.ts"
import type { OverlaySettings } from "../shared/Settings.ts"
import { Actions } from "./Actions.tsx"
import { AskPanel } from "./AskPanel.tsx"
import { Check } from "./Check.tsx"
import { hostAt } from "./Host.ts"
import { allowed, editorFor, overlayPostId, X } from "./Selectors.ts"

const profileHandle = (element: Element) => {
  const hover = element.closest(X.hover)
  const path = hover
    ? hover.querySelector(X.profileLink)?.getAttribute("href")
    : pageKindOf(location.pathname) === "profile"
    ? location.pathname
    : null
  return path?.match(/^\/([a-zA-Z0-9_]{1,15})(?:\/|$)/)?.[1]?.toLowerCase()
}

export const mount = (settings: OverlaySettings) => {
  const hosts = new Map<Element, ReturnType<typeof hostAt>>()
  const visible = new Set<Element>()
  const watched = new Set<Element>()
  let panel: ReturnType<typeof hostAt> | undefined
  let controller: AbortController | undefined
  let view: View | null = null
  let timer: number | undefined
  let frame: number | undefined
  let previous = ""
  let stopped = false
  let revision = 0

  let panelPost: XPostId | undefined
  const hide = () => {
    if (!panel) return
    panel.host.hidden = true
    panel.host.style.display = "none"
  }
  const close = () => {
    panelPost = undefined
    controller?.abort()
    panel?.remove()
    panel = undefined
  }
  const dock = () => {
    if (!panel || panel.host.hidden) return
    const right = document.querySelector(X.primary)?.getBoundingClientRect().right
    const room = right === undefined ? 0 : innerWidth - right - 24
    const wide = innerWidth >= 1100 && room >= 410
    Object.assign(panel.host.style, {
      position: "fixed",
      zIndex: "2147483646",
      height: "min(760px, calc(100dvh - 24px))",
      bottom: "12px",
      left: wide ? `${right! + 12}px` : "auto",
      right: wide ? "auto" : "12px",
      width: wide ? `${Math.min(460, room)}px` : "min(460px, calc(100vw - 24px))",
      display: "block"
    })
  }
  const open = (postId: XPostId) => {
    if (stopped || isPrivatePage(location.pathname)) return
    if (panel && panelPost === postId) {
      panel.host.hidden = false
      dock()
      return
    }
    close()
    panelPost = postId
    controller = new AbortController()
    panel = hostAt(document.body)
    dock()
    const { signal } = controller
    const { root } = panel
    const show = (result: View | null) => {
      if (signal.aborted || isPrivatePage(location.pathname)) return
      if (result) {
        root.render(<AskPanel postId={postId} view={result} close={hide} signal={signal} />)
        return
      }

      panelPost = undefined
      root.render(
        <div className="rounded-xl border border-border bg-bg p-4 text-sm text-fg shadow-menu">
          <p role="alert">Couldn’t connect to tide. Check the extension connection.</p>
          <div className="mt-3 flex gap-4">
            <button type="button" onClick={() => open(postId)}>Try again</button>
            <button type="button" onClick={close}>Close</button>
          </div>
        </div>
      )
    }

    if (view) return show(view)

    root.render(<p role="status" className="rounded-xl bg-bg p-4 text-sm text-fg">Connecting to tide…</p>)
    void ask({ type: "overlayRead", postIds: [], handles: [] }).then(show, () => show(null))
  }

  const render = (anchor: Element, node: ReactNode, before = false) => {
    const parent = before ? anchor.parentElement : anchor
    if (!parent) return
    let target = hosts.get(anchor)
    if (
      target &&
      (!target.host.isConnected || target.host.parentElement !== parent ||
        (before && target.host.nextSibling !== anchor))
    ) {
      target.remove()
      target = undefined
    }
    if (!target) {
      target = hostAt(parent, before ? anchor : null)
      hosts.set(anchor, target)
    }
    target.root.render(node)
  }

  const refresh = () => {
    frame = undefined
    if (stopped) return
    if (isPrivatePage(location.pathname)) return clear()
    const active = new Set<Element>()
    const postIds = new Set<XPostId>()
    const handles = new Set<string>()
    for (const item of watched) {
      if (!allowed(item)) {
        intersection.unobserve(item)
        watched.delete(item)
        visible.delete(item)
      }
    }
    const observe = (selector: string) => {
      for (const item of document.querySelectorAll(selector)) {
        if (watched.has(item) || !allowed(item)) continue
        watched.add(item)
        intersection.observe(item)
      }
    }
    if (settings.dots) observe(X.post)
    if (settings.badges) observe(`${X.profile}, ${X.hover}`)
    // Virtualized rows can have zero-height wrappers. The button belongs to the live action row,
    // while server lookups stay limited to posts that intersect the viewport.
    const targets = new Set(visible)
    if (settings.ask) {
      for (const control of document.querySelectorAll(`${X.bookmark}, ${X.actions}`)) {
        const post = control.closest(X.post)
        if (post && !control.closest("[data-testid='quoteTweet']")) targets.add(post)
      }
    }
    for (const element of targets) {
      if (!allowed(element)) continue
      if (element.matches(X.post)) {
        const postId = overlayPostId(element)
        const bookmark = [...element.querySelectorAll(X.bookmark)].find((button) =>
          button.closest(X.post) === element && !button.closest("[data-testid='quoteTweet']")
        )
        const actions = bookmark?.closest("[role='group']") ??
          [...element.querySelectorAll(X.actions)].find((group) =>
            group.closest(X.post) === element && !group.closest("[data-testid='quoteTweet']")
          )
        if (!bookmark && !actions) continue
        if (!postId) continue
        if (settings.dots && visible.has(element)) postIds.add(postId)
        const author = authorOf(element)
        if (settings.badges && visible.has(element) && author && /^[a-zA-Z0-9_]{1,15}$/.test(author)) {
          handles.add(author.toLowerCase())
        }
        if (settings.ask || view) {
          // Keep the drop in the bookmark cluster even when X nests the button inside several wrappers.
          let anchor = bookmark?.closest("button, [role='button']") ?? bookmark ?? actions
          if (
            bookmark?.matches("[data-engagement-action]") && bookmark.parentElement?.parentElement &&
            bookmark.parentElement !== actions &&
            getComputedStyle(bookmark.parentElement.parentElement).display === "flex"
          ) {
            anchor = bookmark.parentElement
          } else if (bookmark) {
            while (
              anchor?.parentElement && anchor.parentElement !== actions &&
              anchor.parentElement !== element &&
              (getComputedStyle(anchor.parentElement).flexDirection === "column" ||
                getComputedStyle(anchor.parentElement).overflowX === "hidden")
            ) {
              anchor = anchor.parentElement
            }
          }
          if (!anchor || !allowed(anchor)) continue
          active.add(anchor)
          render(anchor, createElement(Actions, { postId, view, settings, onOpen: open }), !!bookmark)
          const host = hosts.get(anchor)?.host
          if (host) {
            host.title = settings.ask ? "Ask tide" : ""
            host.style.position = "relative"
            host.style.zIndex = "1"
          }
        }
      } else {
        if (element.matches(X.hover) && element.querySelector(X.profile)) continue
        const handle = profileHandle(element)
        if (!handle) continue
        handles.add(handle)
        const person = view?.people.find((p) => p.handle === handle)
        if (!person) continue
        active.add(element)
        render(
          element,
          <PersonBadges
            circle={person.circle}
            reply={person.reply}
            waitingSince={person.since === null ? null : new Date(person.since)}
            now={new Date()}
          />
        )
      }
    }
    if (settings.check) {
      for (const button of document.querySelectorAll(X.submit)) {
        if (!allowed(button) || !editorFor(button)) continue
        active.add(button)
        render(button, <Check button={button} />, true)
      }
    }
    for (const [anchor, host] of hosts) {
      if (!active.has(anchor)) {
        host.remove()
        hosts.delete(anchor)
      }
    }
    const request = { type: "overlayRead" as const, postIds: [...postIds], handles: [...handles] }
    const key = visible.size === 0 ? "" : JSON.stringify(request)
    if (previous === key) return
    previous = key
    const mine = ++revision
    clearTimeout(timer)
    if (!key) return
    timer = window.setTimeout(() => {
      if (stopped || isPrivatePage(location.pathname)) return
      void ask(request).then((answer) => {
        if (stopped || mine !== revision || isPrivatePage(location.pathname)) return
        view = answer
        schedule()
      }, () => {
        if (stopped || mine !== revision) return
        view = null
        schedule()
      })
    }, 300)
  }
  const schedule = () => {
    if (!stopped && frame === undefined) frame = requestAnimationFrame(refresh)
  }
  const clear = () => {
    revision++
    previous = ""
    view = null
    close()
    clearTimeout(timer)
    for (const host of hosts.values()) host.remove()
    hosts.clear()
    intersection.disconnect()
    visible.clear()
    watched.clear()
  }
  const intersection = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting && watched.has(entry.target)) visible.add(entry.target)
      else visible.delete(entry.target)
    }
    schedule()
  })
  const observer = new MutationObserver(() => {
    if (isPrivatePage(location.pathname)) clear()
    else schedule()
  })
  const theme = new MutationObserver(() => {
    panel?.theme()
    for (const host of hosts.values()) host.theme()
  })
  theme.observe(document.body, { attributes: true, attributeFilter: ["style", "class"] })
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["href", "data-testid", "data-engagement-action", "aria-label", "role"]
  })
  window.addEventListener("resize", dock)
  let path = location.pathname
  const navigate = () => {
    if (path === location.pathname) return
    close()
    path = location.pathname
    if (isPrivatePage(path)) clear()
    else schedule()
  }
  window.addEventListener("popstate", navigate)
  const navigation = window.setInterval(navigate, 500)
  const expiry = window.setInterval(() => {
    previous = ""
    schedule()
  }, 60000)
  refresh()
  return () => {
    stopped = true
    window.removeEventListener("resize", dock)
    window.removeEventListener("popstate", navigate)
    clearInterval(navigation)
    clearInterval(expiry)
    if (frame !== undefined) cancelAnimationFrame(frame)
    observer.disconnect()
    theme.disconnect()
    clear()
  }
}
