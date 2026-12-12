/**
 * Preview on the catalog origin only. No identity or storage client is loaded.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ThemeSwitch } from "@envoyos/ui/theme"
import { Toaster } from "@envoyos/ui/toast"
import { MotionConfig } from "motion/react"
import { useLayoutEffect, useRef, useState } from "react"

import { Screen as Auth } from "../../../auth/src/Screen"
import { Home } from "../../../home/src/Home"
import { Screen as Share } from "../../../share/src/Screen"
import { PAGES } from "../registry.ts"
import { bindExample } from "./examples.ts"

const screens = {
  Home: { home: "Wallpaper", launcher: "Launcher" },
  Account: {
    auth: "Sign in",
    setup: "Enroll or recover",
    invitation: "Email verification",
    passkeys: "Manage access",
    pairing: "Pair device",
    codes: "Recovery codes",
    revoke: "Revoke access",
    denied: "Verification failed",
    signed: "Signed in"
  },
  Share: {
    share: "Passphrase",
    file: "Download",
    text: "Text preview",
    drop: "Upload file",
    uploading: "Upload progress",
    upload: "Send text",
    empty: "Empty collection",
    expired: "Expired link"
  }
}

function openExample(state: string) {
  location.assign("/?preview=" + encodeURIComponent(state))
}

/**
 * A linkable, full-size rendering of the actual system screen with local interactions.
 *
 * @stability unstable
 * @category previews
 * @since 0.0.1
 */
export default function Preview({ state }: { readonly state: string }) {
  const home = Object.hasOwn(screens.Home, state)
  const account = Object.hasOwn(screens.Account, state)
  const share = Object.hasOwn(screens.Share, state)
  const page = PAGES.find((entry) => entry.section + "/" + entry.slug === state)
  const [collapsed, setCollapsed] = useState(home)
  const content = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if ((!account && !share) || !content.current) return

    return bindExample(content.current, state, openExample)
  }, [account, share, state])

  return (
    <MotionConfig reducedMotion="user">
      <div ref={content}>
        {home ? <Home preview showLauncher={state === "launcher"} /> : account ? <Auth /> : share ?
          <Share /> :
          page ?
          (
            <main className="mx-auto flex max-w-4xl flex-col gap-12 px-4 py-24">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-3xl font-medium">{page.meta.title}</h1>
                <ThemeSwitch className="w-32 sm:hidden" />
              </header>
              <page.Component />
              <Toaster />
            </main>
          ) :
          <p role="status" className="p-24">Unknown preview</p>}
      </div>
      <aside
        aria-label="Preview controls"
        className={"z-50 flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-lg border border-hairline bg-popover/95 p-1 text-xs text-fg shadow-card " +
          (account || share ? "relative ml-auto mr-3 -mt-14 mb-3 w-fit" : "fixed top-3 right-3")}
      >
        <button
          type="button"
          aria-label="Preview controls"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
          className="rounded-sm px-1 py-1.5 text-fg-muted hover:bg-hover focus-ring"
        >
          Preview
        </button>
        {!collapsed && (
          <>
            {page && <ThemeSwitch className="hidden w-32 shrink-0 sm:flex" />}
            <select
              className="min-w-0 max-w-48 rounded-sm bg-field px-2 py-1.5 focus-ring"
              aria-label="Preview screen"
              value={state}
              onChange={(event) => openExample(event.currentTarget.value)}
            >
              {Object.entries(screens).map(([group, options]) => (
                <optgroup label={group} key={group}>
                  {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </optgroup>
              ))}
              <optgroup label="Catalog">
                {PAGES.map((entry) => (
                  <option key={entry.section + entry.slug} value={entry.section + "/" + entry.slug}>
                    {entry.meta.title}
                  </option>
                ))}
              </optgroup>
            </select>
            <a
              href={page ? "/" + page.section + "/" + page.slug : "/"}
              className="rounded-sm px-2 py-1.5 hover:bg-hover focus-ring"
            >
              Exit
            </a>
          </>
        )}
      </aside>
    </MotionConfig>
  )
}
