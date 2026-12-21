/**
 * Forward geocoding for application-owned location fields.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Option, Redacted, Schema } from "effect"
import { HttpClientRequest } from "effect/http"

import { ProcessingSettings } from "../../config/ProcessingSettings.ts"
import { ProcessingError, request } from "./Transport.ts"

const google = Schema.Struct({
  status: Schema.String,
  results: Schema.Array(Schema.Struct({
    formatted_address: Schema.String,
    geometry: Schema.Struct({ location: Schema.Struct({ lat: Schema.Finite, lng: Schema.Finite }) })
  }))
})

const mapbox = Schema.Struct({
  features: Schema.Array(Schema.Struct({
    properties: Schema.Struct({ full_address: Schema.optionalKey(Schema.String), name: Schema.String }),
    geometry: Schema.Struct({ coordinates: Schema.Tuple([Schema.Finite, Schema.Finite]) })
  }))
})

const places = Schema.Array(Schema.Struct({
  display_name: Schema.String,
  lat: Schema.NumberFromString,
  lon: Schema.NumberFromString
}))

const lookup = Effect.fnUntraced(function*(address: string) {
  const { provider, googleMapsKey, mapboxToken, nominatimUrl, nominatimUserAgent } = (yield* ProcessingSettings)
    .geocoding

  if (provider === "off") return yield* new ProcessingError({ reason: "Unconfigured" })

  if (provider === "google") {
    if (Option.isNone(googleMapsKey)) return yield* new ProcessingError({ reason: "Unconfigured" })

    const key = googleMapsKey.value
    const body = yield* request(
      HttpClientRequest.get("https://maps.googleapis.com/maps/api/geocode/json").pipe(
        HttpClientRequest.setUrlParams({ address, key: Redacted.value(key) })
      )
    )
    const result = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(google))(body.toString("utf8"))

    if (result.status !== "OK" && result.status !== "ZERO_RESULTS") {
      return yield* new ProcessingError({ reason: "Unavailable" })
    }

    return result.results.map(({ formatted_address, geometry }) => ({
      label: formatted_address,
      latitude: geometry.location.lat,
      longitude: geometry.location.lng
    }))
  }

  if (provider === "mapbox") {
    if (Option.isNone(mapboxToken)) return yield* new ProcessingError({ reason: "Unconfigured" })

    const token = mapboxToken.value
    const body = yield* request(
      HttpClientRequest.get("https://api.mapbox.com/search/geocode/v6/forward").pipe(
        HttpClientRequest.setUrlParams({ q: address, access_token: Redacted.value(token), limit: "5" })
      )
    )
    const result = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(mapbox))(body.toString("utf8"))

    return result.features.map(({ properties, geometry }) => ({
      label: properties.full_address ?? properties.name,
      latitude: geometry.coordinates[1],
      longitude: geometry.coordinates[0]
    }))
  }

  if (Option.isNone(nominatimUrl) || Option.isNone(nominatimUserAgent)) {
    return yield* new ProcessingError({ reason: "Unconfigured" })
  }

  const body = yield* request(
    HttpClientRequest.get(nominatimUrl.value + "/search").pipe(
      HttpClientRequest.setHeader("User-Agent", nominatimUserAgent.value),
      HttpClientRequest.setUrlParams({ q: address, format: "jsonv2", limit: "5" })
    )
  )
  const result = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(places))(body.toString("utf8"))

  return result.map(({ display_name, lat, lon }) => ({ label: display_name, latitude: lat, longitude: lon }))
})

/**
 * Return at most five positions. Keep provider keys and addresses out of diagnostics.
 * An unset or `off` provider, or missing provider settings, fail with `Unconfigured`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const geocode = Effect.fn("Processing.geocode")(function*(address: string) {
  if (!address.trim() || address.length > 512) return yield* new ProcessingError({ reason: "InvalidInput" })

  const locations = yield* lookup(address.trim()).pipe(
    Effect.mapError((error) =>
      new ProcessingError({
        reason: error instanceof ProcessingError && error.reason === "Unconfigured" ? "Unconfigured" : "Unavailable"
      })
    )
  )

  if (locations.some((row) => !(Math.abs(row.latitude) <= 90 && Math.abs(row.longitude) <= 180))) {
    return yield* new ProcessingError({ reason: "Unavailable" })
  }

  return locations.slice(0, 5)
})
