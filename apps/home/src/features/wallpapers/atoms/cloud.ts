/**
 * Transfer wallpaper packages only for a signed-in Home owner.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { useLaunch } from "@envoyos/react-host/Launch"
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Effect, Schema } from "effect"
import { FetchHttpClient, HttpBody, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Atom } from "effect/reactivity"

const uploaded = Schema.Struct({ id: Schema.String.check(Schema.isUUID()) })
const contentType = "application/zip"

const transfer = (request: HttpClientRequest.HttpClientRequest) =>
  HttpClient.execute(request).pipe(
    Effect.provideService(FetchHttpClient.RequestInit, { credentials: "include", redirect: "error" }),
    Effect.provide(FetchHttpClient.layer),
    Effect.flatMap(HttpClientResponse.filterStatusOk)
  )

const wallpaperCloudAtom = Atom.make((get) => {
  const connection = get(apiConnectionAtom)

  if (connection?._tag !== "Live" || !connection.csrf) return undefined

  const url = connection.origin + "/system/wallpapers"
  const headers = { "x-csrf": connection.csrf }

  return {
    upload: Effect.fnUntraced(function*(file: File) {
      const body = HttpBody.raw(file, { contentType })
      const response = yield* transfer(HttpClientRequest.post(url, { headers, body }))
      const { id } = yield* Schema.decodeUnknownEffect(uploaded)(yield* response.json)

      return id
    }),
    download: Effect.fnUntraced(function*(id: string) {
      const response = yield* transfer(HttpClientRequest.get(url, { urlParams: { id } }))
      const buffer = yield* response.arrayBuffer

      return new Blob([buffer], { type: contentType })
    }),
    remove: (id: string) =>
      transfer(HttpClientRequest.post(url + "/remove", { headers, urlParams: { id } })).pipe(Effect.asVoid)
  }
})

/** @internal */
export function useWallpaperCloud() {
  const session = useLaunch()?.session
  const scope = useHomeScope()
  const cloud = useAtomValue(wallpaperCloudAtom)

  return session?.actor.kind === "owner" && session.actor.id === scope ? cloud : undefined
}
