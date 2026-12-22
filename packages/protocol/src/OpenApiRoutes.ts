/**
 * Compile a local OpenAPI document into the same reviewable requests in Console and Core.
 * @stability unstable
 * @since 0.0.1
 */
import { Result, Schema } from "effect"

import type { ImportApi, Route } from "./OpenApi.ts"

const object = (value: unknown): value is Schema.JsonObject =>
  !!value && typeof value === "object" && !Array.isArray(value)
const safe = (name: string) =>
  /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,95}$/.test(name) && !Object.hasOwn(Object.prototype, name) && name !== "prototype"
const methods = Schema.is(Schema.Literals(["GET", "POST", "PUT", "PATCH", "DELETE"]))
const fieldTypes = ["integer", "number", "boolean", "string"]
const openApiMessages = {
  Object: "Expected an object.",
  Reference: "Only local component references are supported.",
  Component: "Missing local component.",
  ChainedReference: "Chained references are unsupported.",
  SchemaSize: "Schema is too large or recursive.",
  SchemaType: "Unsupported schema type.",
  FieldName: "Unsupported field name.",
  SecurityScheme: "Choose a single security scheme.",
  Credentials: "Multiple credentials are unsupported.",
  Scopes: "Invalid OAuth scopes.",
  AuthorizationCode: "OAuth requires authorization code sign-in.",
  Authentication: "Use OAuth, bearer authentication or a header API key.",
  ServerOverride: "Per-operation server overrides are unsupported.",
  Path: "Unsafe path.",
  OperationId: "Use a short, unique operation ID.",
  Parameters: "Invalid parameters.",
  ParameterLocation: "Only named path and query parameters are supported.",
  InputName: "Ambiguous input name.",
  ParameterType: "Use scalar path and query parameters.",
  Template: "Path parameters must match the template.",
  Body: "Only JSON request bodies are supported.",
  Server: "Enter a public HTTPS server URL without credentials, query or fragment.",
  Document: "Choose an OpenAPI 3.0 or 3.1 document with paths.",
  DocumentSize: "Use a document up to 1 MiB.",
  Selection: "Select supported operations with one authentication method.",
  OAuthScheme: "Select one OAuth scheme.",
  Credential: "Check the credential required by the selection."
}

/**
 * An OpenAPI document, operation or selection is unsupported. `reason` names the failed rule, and `message` is a short
 * sentence for the owner importing the document.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class OpenApiError extends Schema.TaggedError<OpenApiError>("@envoyos/protocol/OpenApiRoutes/OpenApiError")(
  "OpenApiError",
  { reason: Schema.Literals(Object.keys(openApiMessages) as Array<keyof typeof openApiMessages>) }
) {
  override get message() {
    return openApiMessages[this.reason]
  }
}

const invalid = (reason: OpenApiError["reason"]) => Result.fail(new OpenApiError({ reason }))

function resolve(doc: Schema.JsonObject, value: unknown): Result.Result<Schema.JsonObject, OpenApiError> {
  if (!object(value)) return invalid("Object")
  if (!Object.hasOwn(value, "$ref")) return Result.succeed(value)
  const ref = value.$ref
  if (typeof ref !== "string" || !ref.startsWith("#/components/")) return invalid("Reference")
  let current = doc
  for (const key of ref.slice(2).split("/")) {
    const part = key.replaceAll("~1", "/").replaceAll("~0", "~")
    const next: Schema.Json = current[part]
    if (!Object.hasOwn(current, part) || !object(next)) return invalid("Component")
    current = next
  }
  if (current.$ref) return invalid("ChainedReference")
  return Result.succeed(current)
}

function shape(
  doc: Schema.JsonObject,
  value: unknown,
  budget: { left: number },
  depth = 0
): Result.Result<Schema.JsonObject, OpenApiError> {
  return Result.gen(function*() {
    if (depth > 10 || --budget.left < 0) return yield* invalid("SchemaSize")
    const schema = yield* resolve(doc, value)
    const type = String(schema.type ?? (schema.properties ? "object" : ""))
    if (
      ![...fieldTypes, "array", "object"].includes(type) || schema.oneOf || schema.anyOf || schema.allOf || schema.not
    ) {
      return yield* invalid("SchemaType")
    }
    const out: Record<string, Schema.Json> = { type }
    if (schema.nullable === true) out.nullable = true
    if (Array.isArray(schema.enum) && schema.enum.every((entry) => entry === null || typeof entry !== "object")) {
      out.enum = schema.enum
    }
    for (const key of ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"]) {
      if (typeof schema[key] === "number") out[key] = schema[key]
    }
    if (type === "array") out.items = yield* shape(doc, schema.items, budget, depth + 1)
    if (type === "object") {
      const properties: Record<string, Schema.Json> = {}
      for (const [key, property] of Object.entries(object(schema.properties) ? schema.properties : {})) {
        if (!safe(key)) return yield* invalid("FieldName")
        properties[key] = yield* shape(doc, property, budget, depth + 1)
      }
      out.properties = properties
      out.additionalProperties = schema.additionalProperties !== false
      if (Array.isArray(schema.required)) out.required = schema.required
    }
    return out
  })
}

type OAuth = NonNullable<Route["oauth"]>

function authHeader(doc: Schema.JsonObject, security: unknown): Result.Result<string | OAuth, OpenApiError> {
  return Result.gen(function*() {
    if (security === undefined || Array.isArray(security) && security.length === 0) return ""
    if (!Array.isArray(security) || !object(security[0]) || security.length !== 1) {
      return yield* invalid("SecurityScheme")
    }
    const names = Object.keys(security[0])
    if (names.length === 0) return ""
    if (names.length !== 1) return yield* invalid("Credentials")
    const components = yield* resolve(doc, doc.components)
    const schemes = yield* resolve(doc, components.securitySchemes)
    const scheme = yield* resolve(doc, schemes[names[0]])
    if (scheme.type === "oauth2" || scheme.type === "openIdConnect") {
      const required = security[0][names[0]]
      const valid = (scope: unknown): scope is string =>
        typeof scope === "string" && /^[\x21\x23-\x5b\x5d-\x7e]{1,512}$/.test(scope)
      if (!Array.isArray(required) || required.length > 256 || !required.every(valid)) {
        return yield* invalid("Scopes")
      }
      if (scheme.type === "openIdConnect") {
        const url = scheme.openIdConnectUrl
        const issuer = typeof url === "string" && url.endsWith("/.well-known/openid-configuration")
          ? url.slice(0, -"/.well-known/openid-configuration".length) :
          ""
        return { scheme: names[0], issuer, required }
      }
      const flow = yield* resolve(doc, (yield* resolve(doc, scheme.flows)).authorizationCode)
      if (typeof flow.authorizationUrl !== "string" || typeof flow.tokenUrl !== "string") {
        return yield* invalid("AuthorizationCode")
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
      /^(?!(?:authorization|proxy-.*|host|content-.*|connection|accept.*|cookie|transfer-encoding|upgrade|expect|te|trailer|forwarded|x-forwarded-.*|x-real-ip|true-client-ip|cf-connecting-ip|x-client-ip|x-http-method.*|x-original-.*|x-rewrite-.*|range|referer|origin|user-agent)$)[a-z0-9_-]{1,64}$/i
        .test(scheme.name)
    ) return scheme.name
    return yield* invalid("Authentication")
  })
}

function compile(
  doc: Schema.JsonObject,
  base: string,
  path: string,
  item: Schema.JsonObject,
  method: Route["method"],
  op: Schema.JsonObject,
  budget: { left: number }
): Result.Result<Route, OpenApiError> {
  return Result.gen(function*() {
    if (item.servers || op.servers) return yield* invalid("ServerOverride")
    if (
      !/^\/[a-zA-Z0-9._~{}:/-]*$/.test(path) || path.includes("//") ||
      path.split("/").some((segment) => segment === "." || segment === "..")
    ) return yield* invalid("Path")
    const id = String(
      op.operationId ?? method.toLowerCase() + "_" + path.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "")
    )
    if (!safe(id)) return yield* invalid("OperationId")
    const properties: Route["properties"] = {}
    const required: Array<string> = []
    const params: Array<string> = []
    const query: Array<string> = []
    const fields = new Map<string, Schema.JsonObject>()
    for (const source of [item.parameters, op.parameters]) {
      if (source === undefined) continue
      if (!Array.isArray(source)) return yield* invalid("Parameters")
      for (const parameter of source) {
        const field = yield* resolve(doc, parameter)
        if (typeof field.name !== "string" || !safe(field.name) || !["path", "query"].includes(String(field.in))) {
          return yield* invalid("ParameterLocation")
        }
        fields.set(String(field.in) + "." + field.name, field)
      }
    }
    for (const parameter of fields.values()) {
      const name = String(parameter.name)
      if (Object.hasOwn(properties, name) || name === "body") return yield* invalid("InputName")
      const field = yield* shape(doc, parameter.schema, budget)
      if (
        !fieldTypes.includes(String(field.type)) || field.nullable ||
        parameter.style && parameter.style !== (parameter.in === "path" ? "simple" : "form")
      ) return yield* invalid("ParameterType")
      properties[name] = field
      if (parameter.required === true || parameter.in === "path") required.push(name)
      if (parameter.in === "path") params.push(name)
      else query.push(name)
    }
    const remaining = params.reduce((template, key) => template.replaceAll("{" + key + "}", ""), path)
    if (/[{}]/.test(remaining) || params.some((name) => !path.includes("{" + name + "}"))) {
      return yield* invalid("Template")
    }
    if (op.requestBody !== undefined) {
      const body = yield* resolve(doc, op.requestBody)
      const content = yield* resolve(doc, body.content)
      const json = content["application/json"]
      if (method === "GET" || !object(json)) return yield* invalid("Body")
      properties.body = yield* shape(doc, json.schema, budget)
      if (body.required === true) required.push("body")
    }
    const security = yield* authHeader(doc, op.security === undefined ? doc.security : op.security)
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
  })
}

/**
 * Show skipped routes individually. Never fetch references or evaluate supplied patterns. Fails with `OpenApiError`
 * when the server URL or the document as a whole is unsupported; an unsupported operation is listed in `skipped`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function inspectApi(document: Schema.JsonObject, server: string) {
  return Result.gen(function*() {
    const url = URL.parse(server)
    if (
      !url || url.protocol !== "https:" || url.port || url.hostname.startsWith("[") ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) || url.username || url.password || url.search || url.hash ||
      !/^\/[a-zA-Z0-9._~/-]*$/.test(url.pathname) || url.pathname.includes("//") ||
      url.href !== server && url.origin !== server
    ) return yield* invalid("Server")
    if (!/^3\.[01]\.\d+$/.test(String(document.openapi)) || !object(document.paths)) {
      return yield* invalid("Document")
    }
    if (JSON.stringify(document).length > 1048576) return yield* invalid("DocumentSize")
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
        const compiled = resolve(document, op).pipe(
          Result.flatMap((operation) =>
            compile(document, url.pathname.replace(/\/$/, ""), path, item, method, operation, budget)
          )
        )

        if (Result.isFailure(compiled)) {
          skipped.push(method + " " + path + " " + compiled.failure.message)
          continue
        }

        const route = compiled.success

        if (ids.has(route.id)) {
          skipped.push(method + " " + path + " duplicates operation ID " + route.id + ".")
          continue
        }

        ids.add(route.id)
        routes.push(route)
      }
    }
    return { routes, skipped, origin: url.origin }
  })
}

/**
 * Map the owner's selection to immutable operation names. Fails with `OpenApiError` when the selection is empty,
 * mixes credentials or does not match the credential supplied.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function selectRoutes(input: typeof ImportApi.Type, oauth = false) {
  return Result.gen(function*() {
    const { origin, routes } = yield* inspectApi(input.document, input.server)
    const selected = routes.filter((route) => input.selected.includes(route.id))
    if (
      !selected.length || selected.length !== input.selected.length ||
      new Set(selected.map((route) => route.auth).filter(Boolean)).size > 1
    ) return yield* invalid("Selection")
    if (oauth) {
      if (
        input.key || !selected.some((route) => route.auth === "Authorization") ||
        new Set(selected.flatMap((route) => route.oauth ? [route.oauth.scheme] : [])).size > 1
      ) return yield* invalid("OAuthScheme")
    } else if (
      selected.some((route) => route.oauth || !!route.auth && !input.key) ||
      input.key && !selected.some((route) => route.auth)
    ) {
      return yield* invalid("Credential")
    }
    return {
      origin,
      routes: selected.map(({ oauth: scheme, ...route }) => ({
        ...route,
        id: "openapi." + input.namespace + "." + route.id,
        ...scheme && { oauth: { scheme: scheme.scheme, required: scheme.required } }
      }))
    }
  })
}

function accepts(field: Schema.JsonObject, json: Schema.Json): boolean {
  if (json === null) return field.nullable === true
  if (Array.isArray(field.enum) && !field.enum.includes(json)) return false
  if (field.type === "object") {
    if (!object(json) || !object(field.properties)) return false
    const properties = field.properties
    if (
      Array.isArray(field.required) &&
      field.required.some((key) => typeof key !== "string" || !Object.hasOwn(json, key))
    ) {
      return false
    }
    return Object.entries(json).every(([key, value]) =>
      Object.hasOwn(properties, key)
        ? object(properties[key]) && accepts(properties[key], value)
        : field.additionalProperties !== false
    )
  }
  if (field.type === "array") {
    const item = field.items
    return Array.isArray(json) && object(item) && json.length >= Number(field.minItems ?? 0) &&
      json.length <= Number(field.maxItems ?? Infinity) && json.every((element) => accepts(item, element))
  }
  if (typeof json === "number") {
    return (field.type === "number" || field.type === "integer" && Number.isInteger(json)) && Number.isFinite(json) &&
      json >= Number(field.minimum ?? -Infinity) && json <= Number(field.maximum ?? Infinity)
  }
  if (typeof json === "string") {
    return field.type === "string" && json.length >= Number(field.minLength ?? 0) &&
      json.length <= Number(field.maxLength ?? Infinity)
  }
  return typeof json === "boolean" && field.type === "boolean"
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
