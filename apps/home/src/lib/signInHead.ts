/**
 * The document head of the sign-in page: its title, manifest and the installation's sign-in branding.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { brandImageAt, installation } from "@envoyos/react/Branding"
import { useLayoutEffect } from "react"

/**
 * Point the shared document's title, manifest, icons and share metadata at the sign-in page while it is mounted, and
 * restore them after. The head comes from `index.html`, outside React, so this edits its elements in place.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSignInHead(title: string) {
  useLayoutEffect(() => {
    const brand = installation?.apps.auth
    const previous = document.title
    const saved: Array<() => void> = []

    function apply(selector: string, key: string, value: string | undefined) {
      const element = document.head.querySelector(selector)
      if (!element || !value) return

      const before = element.getAttribute(key)
      element.setAttribute(key, value)
      saved.push(() => before === null ? element.removeAttribute(key) : element.setAttribute(key, before))
    }

    document.title = title
    const description = brand?.seoDescription ?? brand?.description ??
      "Sign in with your password or passkey, or recover account access."
    apply("link[rel=\"manifest\"]", "href", "/assets/auth.webmanifest")
    apply("link[rel=\"canonical\"]", "href", brand?.origin)
    if (brand?.icon) {
      apply("link[rel=\"icon\"]", "href", brandImageAt(brand.icon, 32))
      apply("link[rel=\"apple-touch-icon\"]", "href", brandImageAt(brand.icon, 180))
    }
    apply("meta[name=\"description\"]", "content", description)
    apply("meta[name=\"theme-color\"]", "content", brand?.themeColor)
    apply("meta[property=\"og:site_name\"]", "content", brand?.name)
    apply("meta[property=\"og:title\"]", "content", title)
    apply("meta[property=\"og:description\"]", "content", description)
    apply("meta[property=\"og:image:alt\"]", "content", brand?.seoImageAlt ?? title)

    const image = brand?.seoImage ?? brand?.icon
    if (image) {
      const url = new URL(image, location.origin).href
      apply("meta[property=\"og:image\"]", "content", url)
      apply("meta[name=\"twitter:image\"]", "content", url)
    }

    return () => {
      document.title = previous
      for (const restore of saved) restore()
    }
  }, [title])
}
