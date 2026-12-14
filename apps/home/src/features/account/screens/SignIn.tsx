import { Glass } from "@envoyos/glass-ui"
import { installation } from "@envoyos/react/Branding"
import { useLayoutEffect, useRef } from "react"

import { Preview, scenarios } from "../../../preview/AccountPreview.tsx"
import { previewState } from "../../../preview/GlassPreview.tsx"
import { Wallpaper } from "../../home/components/Wallpaper.tsx"
import { readAppearance } from "../../home/model/appearance.ts"
import { bindAccount } from "../account.ts"
import { AccountScreen } from "./AccountScreen.tsx"

function Ceremony() {
  const root = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => bindAccount(root.current!), [])

  return (
    <div ref={root}>
      <AccountScreen />
    </div>
  )
}

/** @internal */
export function SignIn() {
  const previewOnly = [...new URLSearchParams(location.search).keys()].every((key) => key === "preview")
  const scenario = previewState("auth", scenarios, previewOnly)

  useLayoutEffect(() => {
    const brand = installation?.apps.auth
    const title = document.title
    const saved: Array<() => void> = []
    function apply(selector: string, key: string, value: string | undefined) {
      const element = document.querySelector(selector)
      if (!element || !value) return
      const previous = element.getAttribute(key)
      element.setAttribute(key, value)
      saved.push(() => previous === null ? element.removeAttribute(key) : element.setAttribute(key, previous))
    }

    document.title = brand?.seoTitle ?? "Sign in"
    const description = brand?.seoDescription ?? brand?.description ??
      "Sign in with a passkey or recover account access."
    apply("link[rel=\"manifest\"]", "href", "/assets/auth.webmanifest")
    apply("link[rel=\"canonical\"]", "href", brand?.origin)
    apply("link[rel=\"icon\"]", "href", brand?.icon)
    apply("link[rel=\"apple-touch-icon\"]", "href", brand?.icon)
    apply("meta[name=\"description\"]", "content", description)
    apply("meta[name=\"theme-color\"]", "content", brand?.themeColor)
    apply("meta[property=\"og:site_name\"]", "content", brand?.name)
    apply("meta[property=\"og:title\"]", "content", document.title)
    apply("meta[property=\"og:description\"]", "content", description)
    apply("meta[property=\"og:image:alt\"]", "content", brand?.seoImageAlt ?? document.title)
    const image = brand?.seoImage ?? brand?.icon
    if (image) {
      const url = new URL(image, location.origin).href
      apply("meta[property=\"og:image\"]", "content", url)
      apply("meta[name=\"twitter:image\"]", "content", url)
    }

    return () => {
      document.title = title
      for (const restore of saved) restore()
    }
  }, [])

  if (scenario) return <Preview scenario={scenario} />
  if (import.meta.env.DEV && location.hostname === "localhost") {
    return (
      <main className="lock-screen justify-center">
        <Wallpaper source={readAppearance(true).appearance.wallpaper} className="lock-wall" />
        <Glass radius={22} bevel={7} tint="rgba(20,24,36,.44)">
          <a className="block rounded-full px-5 py-3 text-sm font-medium hover:bg-white/15" href="?preview">
            Preview Account
          </a>
        </Glass>
      </main>
    )
  }

  return <Ceremony />
}
