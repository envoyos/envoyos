/**
 * Operator-selected file processors, geocoders and the public asset origin.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer } from "effect"

const secret = (name: string) => Config.option(Config.Redacted(name))
const setting = (name: string) => Config.option(Config.NonEmptyString(name))

const make = Effect.gen(function*() {
  // Unset, empty and `off` all disable scanning.
  const scan = yield* Config.String("SCAN_PROVIDER").pipe(
    Config.withDefault(""),
    Config.map((value) => value === "off" ? "" : value)
  )
  const pdf = yield* Config.Literals(["local", "external"], "PDF_PROVIDER").pipe(Config.withDefault("local"))
  const media = yield* Config.Literals(["sharp", "ffmpeg", "remote", "cloudflare"], "MEDIA_PROVIDER").pipe(
    Config.withDefault("sharp")
  )
  const ocr = yield* Config.Literals(["tesseract", "google", "intelligence"], "OCR_PROVIDER").pipe(
    Config.withDefault("tesseract")
  )

  const uploads = {
    previews: yield* Config.Boolean("UPLOAD_PREVIEWS").pipe(Config.withDefault(false)),
    ocr: yield* Config.Boolean("UPLOAD_OCR").pipe(Config.withDefault(false)),
    ocrProfile: yield* Config.NonEmptyString("UPLOAD_OCR_PROFILE").pipe(Config.withDefault("ocr"))
  }

  const worker = { url: yield* setting("PROCESSING_URL"), token: yield* secret("PROCESSING_TOKEN") }
  const cloudflareImages = {
    url: yield* setting("CLOUDFLARE_IMAGES_URL"),
    token: yield* secret("CLOUDFLARE_IMAGES_TOKEN")
  }
  const googleVisionKey = yield* secret("GOOGLE_VISION_KEY")

  // The processors treat an empty geocoder setting as off.
  const geocoding = {
    provider: yield* Config.Literals(["", "off", "nominatim", "google", "mapbox"], "GEOCODING_PROVIDER").pipe(
      Config.withDefault("off"),
      Config.map((value) => value === "" ? "off" : value)
    ),
    googleMapsKey: yield* secret("GOOGLE_MAPS_KEY"),
    mapboxToken: yield* secret("MAPBOX_TOKEN"),
    nominatimUrl: yield* setting("NOMINATIM_URL"),
    nominatimUserAgent: yield* setting("NOMINATIM_USER_AGENT")
  }

  const cdn = {
    provider: yield* Config.Literals(["direct", "cloudflare", "self-hosted"], "CDN_PROVIDER").pipe(
      Config.withDefault("direct")
    ),
    origin: yield* setting("CDN_ORIGIN")
  }

  return { scan, pdf, media, ocr, uploads, worker, cloudflareImages, googleVisionKey, geocoding, cdn }
})

/**
 * The processors, upload outputs and provider credentials this deployment uses. A missing credential or endpoint is
 * `None`, and the processor that needs it fails with `Unconfigured` when called.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ProcessingSettings extends Context.Service<ProcessingSettings, Effect.Success<typeof make>>()(
  "@envoyos/server/ProcessingSettings"
) {
  static readonly layer = Layer.effect(ProcessingSettings, make)
}
