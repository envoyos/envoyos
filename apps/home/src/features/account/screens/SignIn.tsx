import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { useOwner } from "@envoyos/react-host/Owner"
import { previewState } from "@envoyos/react-host/Preview"
import { brandImageAt, installation } from "@envoyos/react/Branding"
import { useLayoutEffect, useRef, useState } from "react"

import { Preview, scenarios } from "../../../preview/AccountPreview.tsx"
import { bindAccount } from "../account.ts"
import { useAccessOptions } from "../components/AccessOption.tsx"
import { type InvitationLink, readInvitation } from "../invitation.ts"
import { AccountScreen } from "./AccountScreen.tsx"

function LiveAccount({ profile, setupLink }: {
  profile: ReturnType<typeof useOwner>
  setupLink: boolean
}) {
  const [link] = useState(readInvitation)
  const [proof, setProof] = useState("")

  useLayoutEffect(() => {
    if (link) history.replaceState(history.state, "", location.pathname + location.search)
  }, [link])

  useLayoutEffect(() => {
    if (!setupLink) return

    function takeProof() {
      if (!/^#setup=[a-zA-Z0-9_-]{43}$/.test(location.hash)) return
      setProof(location.hash.slice(7))
      history.replaceState(history.state, "", location.pathname + location.search)
    }

    takeProof()
    window.addEventListener("hashchange", takeProof)
    return () => window.removeEventListener("hashchange", takeProof)
  }, [setupLink])

  useLayoutEffect(() => {
    if (!setupLink || profile?.setup !== "complete") return
    const url = new URL(location.href)
    url.searchParams.delete("setup")
    history.replaceState(history.state, "", url.pathname + url.search)
  }, [profile, setupLink])

  if (profile === undefined) {
    return (
      <AccessPanel showHeader={false}>
        <p role="status">Opening workspace…</p>
      </AccessPanel>
    )
  }
  if (profile === null && setupLink) {
    return (
      <AccessPanel showHeader={false}>
        <section>
          <h1>Couldn’t reach the workspace</h1>
          <p>
            <a href={location.href}>Try again</a>
          </p>
        </section>
      </AccessPanel>
    )
  }
  if (!profile || profile.setup === "complete") return <Ceremony owner={profile ?? undefined} link={link} />
  if (profile.setup === "expired") {
    const local = location.hostname.endsWith(".localhost")
    const command = local ? "pnpm dev setup" : "envoyos setup --reopen"
    return (
      <AccessPanel showHeader={false}>
        <section>
          <h1>Setup window closed</h1>
          <p>
            Run <code>{command}</code> on the host to open another 10 minutes.
          </p>
          {local
            ? (
              <p>
                For the fixture stack, add <code>--fixtures</code>.
              </p>
            )
            : (
              <p>
                On Dokploy, run <code>node /opt/agent.mjs setup --reopen</code> inside the agent.
              </p>
            )}
          <p>
            <a href={location.href}>Check again</a>
          </p>
        </section>
      </AccessPanel>
    )
  }

  return (
    <Ceremony
      setup={profile.setup}
      remaining={profile.remaining}
      proof={profile.setup === "protected" ? proof : ""}
    />
  )
}

function Ceremony({ owner, setup, remaining, proof, link }: {
  link?: InvitationLink | undefined
  owner?: NonNullable<ReturnType<typeof useOwner>> | undefined
  proof?: string
  setup?: "browser" | "protected" | "recovery" | undefined
  remaining?: number | undefined
}) {
  const root = useRef<HTMLDivElement>(null)

  const controls = useRef<ReturnType<typeof bindAccount> | null>(null)
  const options = useAccessOptions()
  const { setPage } = options

  useLayoutEffect(() => {
    const binding = bindAccount(root.current!, setPage, remaining, proof, link)
    controls.current = binding

    return () => {
      controls.current = null
      binding.dispose()
    }
  }, [remaining, proof, link, setPage])

  return (
    <div ref={root}>
      <AccountScreen
        owner={owner}
        setup={setup}
        options={options}
        onSubmit={(_, form) => controls.current?.submitForm(form)}
        onReplaceCodes={() => controls.current?.replaceCodes()}
      />
    </div>
  )
}

/** @internal */
export function SignIn() {
  const parameters = new URLSearchParams(location.search)
  const setupLink = (!location.hash || /^#setup=[a-zA-Z0-9_-]{43}$/.test(location.hash)) && parameters.has("setup") &&
    [...parameters.keys()].every((key) => key === "setup" || key === "destination")
  const previewOnly = [...parameters.keys()].every((key) => key === "preview")
  const scenario = previewState("auth", scenarios, previewOnly)
  const localPreview = import.meta.env.DEV && location.hostname === "localhost"
  const profile = useOwner(!!scenario || localPreview, "auth")
  const setup = profile ? profile.setup !== "complete" : setupLink || scenario === "setup"
  const restoring = profile?.setup === "recovery"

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

    document.title = restoring ? "Recover workspace" : setup ? "Set up workspace" : brand?.seoTitle ?? "Sign in"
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
  }, [restoring, setup])

  if (scenario) return <Preview scenario={scenario} />
  if (localPreview) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <a href="?preview">Preview Account</a>
      </main>
    )
  }

  return <LiveAccount profile={profile} setupLink={setupLink} />
}
