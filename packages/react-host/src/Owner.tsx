/**
 * Display the public identity without requesting a session.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@effect/atom-react"
import { Effect, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http"
import { AsyncResult, Atom } from "effect/reactivity"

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
  Effect.provideService(FetchHttpClient.RequestInit, { credentials: "omit", cache: "no-store", redirect: "error" }),
  Effect.provide(FetchHttpClient.layer)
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

type App = "home" | "auth" | "console"

// Failures settle to null so callers stop waiting and keep the bundled identity.
const ownerAtom = Atom.family((app: App) =>
  Atom.make(load.pipe(
    Effect.timeout("4 seconds"),
    Effect.tap((owner) => Effect.sync(() => identify(owner, app))),
    Effect.orElseSucceed(() => null)
  ))
)

// Previews never contact the installation, so they read an atom that never loads.
const idle = Atom.make(AsyncResult.initial<typeof Profile.Type | null>())

/**
 * Keep the bundled identity during previews and while the installation is unreachable.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useOwner(preview: boolean, app: App) {
  const result = useAtomValue(preview ? idle : ownerAtom(app))

  return AsyncResult.getOrElse(result, () => undefined)
}
