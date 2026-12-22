/**
 * Turns a provider error body into a short explanation that is safe to show the owner and the calling app.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Predicate, Schema } from "effect"

const limit = 200

// Provider key formats, bearer values and any long opaque token. Some providers echo a masked key in a 401 message.
const tokens = [
  /bearer\s+\S+/gi,
  /\b(?:sk|pk|rk|gsk|xai|hf|csk)[-_][\w-]{8,}/gi,
  /\bAIza[\w-]{20,}/g,
  /[\w-]{40,}/g
]

const text = (value: unknown) => Predicate.isString(value) && value.trim() ? value.trim() : undefined

// A named code such as `model_not_found` or `INVALID_ARGUMENT` says more than a numeric one.
const named = (error: object) => {
  const code = Predicate.hasProperty(error, "code") ? error.code : undefined
  const status = Predicate.hasProperty(error, "status") ? error.status : undefined
  const type = Predicate.hasProperty(error, "type") ? error.type : undefined

  return {
    code: text(code) ?? text(status) ?? text(type) ?? (Predicate.isNumber(code) ? String(code) : undefined),
    message: text(Predicate.hasProperty(error, "message") ? error.message : undefined)
  }
}

// OpenAI, OpenRouter and compatible servers: `{ error: { type, code, message } }`. Anthropic adds a top-level
// `type: "error"`. Google answers `[{ error: { status, message } }]`, Cloudflare `{ errors: [{ code, message }] }`
// and Ollama `{ error: "message" }`.
const fields = (body: unknown): { readonly code?: string | undefined; readonly message?: string | undefined } => {
  if (Array.isArray(body)) return fields(body[0])
  if (!Predicate.isObject(body)) return {}

  if (Predicate.hasProperty(body, "errors") && Array.isArray(body.errors)) return fields(body.errors[0])

  if (Predicate.hasProperty(body, "error")) {
    const error = body.error

    return Predicate.isObject(error) ? named(error) : { message: text(error) }
  }

  return named(body)
}

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))

/**
 * Reads the provider's error code and message from a JSON error body. Every value in `secrets`, such as the API key
 * or the prompt, is replaced, as is anything shaped like a credential. The result is one line of at most 200
 * UTF-16 code units. A body that is not JSON, such as an HTML error page, gives `undefined`, so raw bodies never pass.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const detail = (body: string, secrets: ReadonlyArray<string>): string | undefined => {
  const { code, message } = fields(Option.getOrUndefined(decode(body)))
  const joined = code && message && !message.includes(code) ? code + ": " + message : message ?? code

  if (!joined) return undefined

  // Short secrets would blank out ordinary words, and the credential patterns cover short keys.
  const masked = secrets.filter((secret) => secret.length >= 8).reduce(
    (current, secret) => current.replaceAll(secret, "[redacted]"),
    joined
  )
  const clean = tokens.reduce((current, pattern) => current.replace(pattern, "[redacted]"), masked)
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim()

  if (clean.length <= limit) return clean

  // Never end on half of a surrogate pair.
  const cut = clean.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, "")

  return cut.trimEnd() + "…"
}
