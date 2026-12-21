/**
 * Display the public identity without requesting a session.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Fiber, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http"
import { useEffect, useState } from "react"

import { installation } from "@envoyos/react/Branding"

const Profile = Schema.Struct({
  name: Schema.NullOr(Schema.String),
  image: Schema.NullOr(Schema.String),
  setup: Schema.Literals(["browser", "protected", "recovery", "expired", "complete"]),
  remaining: Schema.optionalKey(Schema.Number)
})

const load = Effect.gen(function*() {
  const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
  const response = yield* client.get("/public/owner.json")

  return yield* HttpClientResponse.schemaBodyJson(Profile)(response)
}).pipe(
  Effect.provideService(FetchHttpClient.RequestInit, { credentials: "omit", cache: "no-store", redirect: "error" })
)

function identify({ name, image }: typeof Profile.Type, app: string) {
  const brand = installation?.apps[app]
  if (name) {
    document.querySelector("meta[property=\"og:site_name\"]")?.setAttribute("content", name)
    document.querySelector("meta[property=\"og:image:alt\"]")?.setAttribute("content", name)
  }

  if (!image || brand?.icon) return

  for (const icon of document.querySelectorAll<HTMLLinkElement>("link[rel=\"icon\"],link[rel=\"apple-touch-icon\"]")) {
    icon.type = "image/png"
    icon.href = image
  }

  if (brand?.seoImage) return
  for (
    const meta of document.querySelectorAll<HTMLMetaElement>("meta[property=\"og:image\"],meta[name=\"twitter:image\"]")
  ) {
    meta.content = image
  }
}

/**
 * Keep the bundled identity during previews and while the installation is unreachable.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useOwner(preview: boolean, app: "home" | "auth" | "console") {
  const [profile, setProfile] = useState<typeof Profile.Type | null>()

  useEffect(() => {
    if (preview) return

    const fiber = Effect.runFork(load.pipe(
      Effect.timeout("4 seconds"),
      Effect.provide(FetchHttpClient.layer),
      Effect.match({
        onSuccess: (owner) => {
          identify(owner, app)
          setProfile(owner)
        },
        onFailure: () => setProfile(null)
      })
    ))

    return () => {
      Effect.runFork(Fiber.interrupt(fiber))
    }
  }, [preview, app])

  return preview ? undefined : profile
}
