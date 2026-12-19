/**
 * Compile a local OpenAPI document into the same reviewable requests in Console and Core.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import type { importApi, Route } from "./OpenApi.ts"

const object = (v: unknown): v is Schema.JsonObject => !!v && typeof v === "object" && !Array.isArray(v)
const safe = (name: string) =>
  /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,95}$/.test(name) && !Object.hasOwn(Object.prototype, name) && name !== "prototype"
const methods = Schema.is(Schema.Literals(["GET", "POST", "PUT", "PATCH", "DELETE"]))
const fieldTypes = ["integer", "number", "boolean", "string"]
const invalid = (message: string): never => {
  throw new Error(message)
}

function resolve(doc: Schema.JsonObject, value: unknown): Schema.JsonObject {
  if (!object(value)) return invalid("Expected an object.")
  if (!Object.hasOwn(value, "$ref")) return value
  const ref = value.$ref
  if (typeof ref !== "string" || !ref.startsWith("#/components/")) {
    return invalid("Only local component references are supported.")
  }
  let current = doc
  for (const key of ref.slice(2).split("/")) {
    const part = key.replaceAll("~1", "/").replaceAll("~0", "~")
    const next: Schema.Json = current[part]
    if (!Object.hasOwn(current, part) || !object(next)) return invalid("Missing local component.")
    current = next
  }
  if (current.$ref) return invalid("Chained references are unsupported.")
  return current
}

function shape(doc: Schema.JsonObject, value: unknown, budget: { left: number }, depth = 0): Schema.JsonObject {
  if (depth > 10 || --budget.left < 0) return invalid("Schema is too large or recursive.")
  const s = resolve(doc, value)
  const type = String(s.type ?? (s.properties ? "object" : ""))
  if (![...fieldTypes, "array", "object"].includes(type) || s.oneOf || s.anyOf || s.allOf || s.not) {
    return invalid("Unsupported schema type.")
  }
  const out: Record<string, Schema.Json> = { type }
  if (s.nullable === true) out.nullable = true
  if (Array.isArray(s.enum) && s.enum.every((v) => v === null || typeof v !== "object")) out.enum = s.enum
  for (const key of ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"]) {
    if (typeof s[key] === "number") out[key] = s[key]
  }
  if (type === "array") out.items = shape(doc, s.items, budget, depth + 1)
  if (type === "object") {
    const properties = object(s.properties) ? s.properties : {}
    out.properties = Object.fromEntries(
      Object.entries(properties).map(([key, v]) => {
        if (!safe(key)) return invalid("Unsupported field name.")
        return [key, shape(doc, v, budget, depth + 1)]
      })
    )
    out.additionalProperties = s.additionalProperties !== false
    if (Array.isArray(s.required)) out.required = s.required
  }
  return out
}

function authHeader(doc: Schema.JsonObject, security: unknown) {
  if (security === undefined || Array.isArray(security) && security.length === 0) return ""
  if (!Array.isArray(security) || !object(security[0]) || security.length !== 1) {
    return invalid("Choose a single security scheme.")
  }
  const names = Object.keys(security[0])
  if (names.length === 0) return ""
  if (names.length !== 1) return invalid("Multiple credentials are unsupported.")
  const components = resolve(doc, doc.components)
  const schemes = resolve(doc, components.securitySchemes)
  const scheme = resolve(doc, schemes[names[0]])
  if (scheme.type === "oauth2" || scheme.type === "openIdConnect") {
    const required = security[0][names[0]]
    const valid = (s: unknown): s is string => typeof s === "string" && /^[\x21\x23-\x5b\x5d-\x7e]{1,512}$/.test(s)
    if (!Array.isArray(required) || required.length > 256 || !required.every(valid)) {
      return invalid("Invalid OAuth scopes.")
    }
    if (scheme.type === "openIdConnect") {
      const url = scheme.openIdConnectUrl
      const issuer = typeof url === "string" && url.endsWith("/.well-known/openid-configuration")
        ? url.slice(0, -"/.well-known/openid-configuration".length) :
        ""
      return { scheme: names[0], issuer, required }
    }
    const flow = resolve(doc, resolve(doc, scheme.flows).authorizationCode)
    if (typeof flow.authorizationUrl !== "string" || typeof flow.tokenUrl !== "string") {
      return invalid("OAuth requires authorization code sign-in.")
    }
    return {
      scheme: names[0],
      authorization: flow.authorizationUrl,
      token: flow.tokenUrl,
      required,
      scopes: object(flow.scopes) ? Object.keys(flow.scopes).slice(0, 256).filter(valid) : required
    }
  }
  if (scheme.type === "http" && String(scheme.scheme).toLowerCase() === "bearer") return "Authorization"
  if (
    scheme.type === "apiKey" && scheme.in === "header" && typeof scheme.name === "string" &&
    /^(?!(?:authorization|proxy-.*|host|content-.*|connection|accept.*|cookie|transfer-encoding|upgrade|expect|te|trailer|forwarded|x-forwarded-.*|x-http-method.*|x-original-.*|x-rewrite-.*|range|referer|origin|user-agent)$)[a-z0-9_-]{1,64}$/i
      .test(scheme.name)
  ) return scheme.name
  return invalid("Use OAuth, bearer authentication or a header API key.")
}

function compile(
  doc: Schema.JsonObject,
  base: string,
  path: string,
  item: Schema.JsonObject,
  method: Route["method"],
  op: Schema.JsonObject,
  budget: { left: number }
): Route {
  if (item.servers || op.servers) return invalid("Per-operation server overrides are unsupported.")
  if (
    !/^\/[a-zA-Z0-9._~{}:/-]*$/.test(path) || path.includes("//") ||
    path.split("/").some((p) => p === "." || p === "..")
  ) return invalid("Unsafe path.")
  const id = String(
    op.operationId ?? method.toLowerCase() + "_" + path.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "")
  )
  if (!safe(id)) return invalid("Use a short, unique operation ID.")
  const properties: Route["properties"] = {}
  const required: Array<string> = []
  const params: Array<string> = []
  const query: Array<string> = []
  const fields = new Map<string, Schema.JsonObject>()
  for (const source of [item.parameters, op.parameters]) {
    if (source === undefined) continue
    if (!Array.isArray(source)) return invalid("Invalid parameters.")
    for (const p of source) {
      const field = resolve(doc, p)
      if (typeof field.name !== "string" || !safe(field.name) || !["path", "query"].includes(String(field.in))) {
        return invalid("Only named path and query parameters are supported.")
      }
      fields.set(String(field.in) + "." + field.name, field)
    }
  }
  for (const p of fields.values()) {
    const name = String(p.name)
    if (Object.hasOwn(properties, name) || name === "body") return invalid("Ambiguous input name.")
    const field = shape(doc, p.schema, budget)
    if (
      !fieldTypes.includes(String(field.type)) || field.nullable ||
      p.style && p.style !== (p.in === "path" ? "simple" : "form")
    ) return invalid("Use scalar path and query parameters.")
    properties[name] = field
    if (p.required === true || p.in === "path") required.push(name)
    if (p.in === "path") params.push(name)
    else query.push(name)
  }
  const remaining = params.reduce((p, key) => p.replaceAll("{" + key + "}", ""), path)
  if (/[{}]/.test(remaining) || params.some((name) => !path.includes("{" + name + "}"))) {
    return invalid("Path parameters must match the template.")
  }
  if (op.requestBody !== undefined) {
    const body = resolve(doc, op.requestBody)
    const content = resolve(doc, body.content)
    if (method === "GET" || !object(content["application/json"])) {
      return invalid("Only JSON request bodies are supported.")
    }
    properties.body = shape(doc, content["application/json"].schema, budget)
    if (body.required === true) required.push("body")
  }
  const security = authHeader(doc, op.security === undefined ? doc.security : op.security)
  const description = method + " " + base + path +
    (typeof op.summary === "string" ? " — " + op.summary.slice(0, 180) : "")
  return {
    id,
    description,
    method,
    path: base + path,
    ...typeof security === "string" ? { auth: security } : { auth: "Authorization", oauth: security },
    query,
    params,
    properties,
    required
  }
}

/**
 * Show skipped routes individually. Never fetch references or evaluate supplied patterns.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function inspectApi(document: Schema.JsonObject, server: string) {
  const url = URL.parse(server)
  if (
    !url || url.protocol !== "https:" || url.port || url.hostname.startsWith("[") ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) || url.username || url.password || url.search || url.hash ||
    !/^\/[a-zA-Z0-9._~/-]*$/.test(url.pathname) || url.pathname.includes("//") ||
    url.href !== server && url.origin !== server
  ) return invalid("Enter a public HTTPS server URL without credentials, query or fragment.")
  if (!/^3\.[01]\.\d+$/.test(String(document.openapi)) || !object(document.paths)) {
    return invalid("Choose an OpenAPI 3.0 or 3.1 document with paths.")
  }
  if (JSON.stringify(document).length > 1048576) return invalid("Use a document up to 1 MiB.")
  const routes: Array<Route> = []
  const skipped: Array<string> = []
  const ids = new Set<string>()
  const budget = { left: 6000 }
  for (const [path, item] of Object.entries(document.paths)) {
    if (!object(item) || item.$ref) {
      skipped.push(path + " has no inline path definition.")
      continue
    }
    for (const [key, op] of Object.entries(item)) {
      const method = key.toUpperCase()
      if (!methods(method)) {
        if (["HEAD", "OPTIONS", "TRACE"].includes(method)) skipped.push(method + " " + path + " is unsupported.")
        continue
      }
      let route: Route
      try {
        route = compile(
          document,
          url.pathname.replace(/\/$/, ""),
          path,
          item,
          method,
          resolve(document, op),
          budget
        )
      } catch (error) {
        skipped.push(method + " " + path + " " + (error instanceof Error ? error.message : "Invalid operation."))
        continue
      }

      if (ids.has(route.id)) {
        skipped.push(method + " " + path + " duplicates operation ID " + route.id + ".")
        continue
      }

      ids.add(route.id)
      routes.push(route)
    }
  }
  return { routes, skipped, origin: url.origin }
}

/**
 * Map the owner's selection to immutable operation names.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function selectRoutes(input: typeof importApi.Type, oauth = false) {
  const { origin, routes } = inspectApi(input.document, input.server)
  const selected = routes.filter((route) => input.selected.includes(route.id))
  if (
    !selected.length || selected.length !== input.selected.length ||
    new Set(selected.map((r) => r.auth).filter(Boolean)).size > 1
  ) return invalid("Select supported operations with one authentication method.")
  if (oauth) {
    if (
      input.key || !selected.some((r) => r.auth === "Authorization") ||
      new Set(selected.flatMap((r) => r.oauth ? [r.oauth.scheme] : [])).size > 1
    ) return invalid("Select one OAuth scheme.")
  } else if (selected.some((r) => r.oauth || !!r.auth && !input.key) || input.key && !selected.some((r) => r.auth)) {
    return invalid("Check the credential required by the selection.")
  }
  return {
    origin,
    routes: selected.map(({ oauth: scheme, ...r }) => ({
      ...r,
      id: "openapi." + input.namespace + "." + r.id,
      ...scheme && { oauth: { scheme: scheme.scheme, required: scheme.required } }
    }))
  }
}

function accepts(field: Schema.JsonObject, v: Schema.Json): boolean {
  if (v === null) return field.nullable === true
  if (Array.isArray(field.enum) && !field.enum.includes(v)) return false
  if (field.type === "object") {
    if (!object(v) || !object(field.properties)) return false
    const properties = field.properties
    if (Array.isArray(field.required) && field.required.some((k) => typeof k !== "string" || !Object.hasOwn(v, k))) {
      return false
    }
    return Object.entries(v).every(([k, value]) =>
      Object.hasOwn(properties, k)
        ? object(properties[k]) && accepts(properties[k], value)
        : field.additionalProperties !== false
    )
  }
  if (field.type === "array") {
    const item = field.items
    return Array.isArray(v) && object(item) && v.length >= Number(field.minItems ?? 0) &&
      v.length <= Number(field.maxItems ?? Infinity) && v.every((x) => accepts(item, x))
  }
  if (typeof v === "number") {
    return (field.type === "number" || field.type === "integer" && Number.isInteger(v)) && Number.isFinite(v) &&
      v >= Number(field.minimum ?? -Infinity) && v <= Number(field.maximum ?? Infinity)
  }
  if (typeof v === "string") {
    return field.type === "string" && v.length >= Number(field.minLength ?? 0) &&
      v.length <= Number(field.maxLength ?? Infinity)
  }
  return typeof v === "boolean" && field.type === "boolean"
}

/**
 * Reject undeclared parameters, path traversal and changes to the selected route.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function routeInput(route: Route, input: Schema.JsonObject) {
  return accepts({
    type: "object",
    additionalProperties: false,
    properties: route.properties,
    required: route.required
  }, input) &&
    route.params.every((name) => /^[a-zA-Z0-9_@+~-][a-zA-Z0-9_.@+~-]{0,511}$/.test(String(input[name])))
}
