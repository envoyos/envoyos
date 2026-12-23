/**
 * Remote installation addresses. Credentials live separately in the system keychain.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, FileSystem, Option, Path, Schema } from "effect"
import { homedir } from "node:os"

import { CliPrecondition, CliUsage } from "./Failure.ts"

const contextName = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,259}$/))
// `format` versions the file; another value is refused rather than guessed at.
const addresses = Schema.Struct({
  format: Schema.Literal(1),
  active: Schema.NullOr(contextName),
  entries: Schema.Array(Schema.Struct({ name: contextName, origin: Schema.String }))
})

const parse = Schema.decodeUnknownEffect(Schema.fromJsonString(addresses))
const invalid = "Expected an HTTPS Home origin such as https://example.org."

const validate = (input: string) => {
  const url = URL.parse(input)

  if (
    !url || url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" ||
    url.search || url.hash || !/^[a-z0-9][a-z0-9.-]*$/.test(url.hostname)
  ) return Effect.fail(new CliUsage({ message: invalid }))

  return Effect.succeed(url.origin)
}

/**
 * Loads the saved installation contexts and returns operations to select, add, use or remove one.
 * @internal
 */
export const contexts = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const config = yield* Config.String("XDG_CONFIG_HOME").pipe(Config.withDefault(""))
  const directory = path.join(config || path.join(homedir(), ".config"), "envoyos")
  const file = path.join(directory, "contexts.json")
  const current = (yield* fs.exists(file))
    ? (yield* fs.readFileString(file).pipe(
      Effect.flatMap(parse),
      Effect.mapError(() =>
        new CliPrecondition({
          message: "Cannot read " + file + ".",
          next: "Fix or remove the file, then add your contexts again."
        })
      )
    ))
    : { format: 1 as const, active: null, entries: [] }

  const select = Effect.fnUntraced(function*(name: string) {
    const item = current.entries.find((entry) => entry.name === name)
    if (!item) return yield* new CliUsage({ message: "Unknown context. Run envoyos context list." })

    return yield* validate(item.origin)
  })

  const change = Effect.fnUntraced(function*(mode: "add" | "use" | "remove", name: string, input?: string) {
    if (!Schema.is(contextName)(name)) return yield* new CliUsage({ message: "Invalid context name." })

    const entries = current.entries.filter((entry) => entry.name !== name)
    let active = current.active

    if (mode === "add") {
      if (entries.length !== current.entries.length) return yield* new CliUsage({ message: "Context already exists." })

      entries.push({ name, origin: yield* validate(input ?? "") })
      active = name
    } else {
      yield* select(name)

      if (mode === "use") active = name
      else if (name === active) active = null
    }

    const next = { format: 1 as const, active, entries: mode === "use" ? current.entries : entries }

    yield* Effect.scoped(Effect.gen(function*() {
      yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
      const temp = yield* fs.makeTempFileScoped({ directory })
      // The temporary file already exists, so the write's mode would not apply.
      yield* fs.chmod(temp, 0o600)
      yield* fs.writeFileString(temp, JSON.stringify(next) + "\n")
      yield* fs.rename(temp, file)
    })).pipe(
      Effect.mapError(() =>
        new CliPrecondition({
          message: "Cannot write " + file + ".",
          next: "Check that you own " + directory + " and that the disk has space."
        })
      )
    )

    return next
  })

  return { current, change, select }
})

/**
 * Resolves the installation origin from an explicit origin, a named context, the active context or the domain settings.
 * @internal
 */
export const resolveOrigin = Effect.fnUntraced(function*(context: string, input: string) {
  if (input && context) return yield* new CliUsage({ message: "Supply either an origin or --context." })
  if (input) return yield* validate(input)
  if (context) return yield* (yield* contexts).select(context)

  const domain = yield* Config.String("OS_DOMAIN").pipe(Config.withDefault(""))
  if (!domain) {
    const saved = yield* contexts
    if (saved.current.active) return yield* saved.select(saved.current.active)
  }

  const hostname = domain || (yield* Config.String("DOMAIN").pipe(Config.withDefault("")))
  if (!hostname) {
    return yield* new CliPrecondition({
      message: "No installation is selected.",
      next: "Run envoyos context add <name> <https://domain> or set OS_DOMAIN."
    })
  }
  if (!/^[a-z0-9.-]+$/i.test(hostname)) return yield* new CliUsage({ message: invalid })

  const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))
  const home = yield* Config.Literals(["", "home"], "OS_HOME_SUBDOMAIN").pipe(Config.withDefault(""))
  return yield* validate("https://" + (home ? home + "." : "") + hostname + ":" + port)
})

const installedOrigins = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({
  origins: Schema.Struct({ home: Schema.String, api: Schema.String, console: Schema.String })
})))

const installedMetadata = (html: string) =>
  installedOrigins(/<script type="application\/json" id="os-installation">([^<]+)<\/script>/.exec(html)?.[1])

/**
 * Returns the Console origin the served Home page names for `origin`, or `undefined`. Console is always the
 * `console.` sibling of the installation root, so any other value is ignored rather than followed.
 * @internal
 */
export function consoleOrigin(origin: string, html: string): string | undefined {
  const host = new URL(origin).host
  const installed = installedMetadata(html)
  if (Option.isNone(installed) || installed.value.origins.home !== origin) return

  const console = installed.value.origins.console
  const roots = host.startsWith("home.") ? [host, host.slice(5)] : [host]

  return roots.some((root) => console === "https://console." + root) ? console : undefined
}

/**
 * Returns the API origin for a home origin, using the sibling `api.` host only when the served page names it.
 * @internal
 */
export function apiOrigin(origin: string, html: string) {
  const host = new URL(origin).host
  let api = "https://api." + host
  // A domain starting with home. may itself be the installation root. Only probe the
  // sibling when the served installation explicitly identifies that exact origin.
  if (host.startsWith("home.")) {
    const sibling = "https://api." + host.slice(5)
    const metadata = /<script type="application\/json" id="os-installation">([^<]+)<\/script>/.exec(html)
    const installed = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({
      origins: Schema.Struct({ home: Schema.String, api: Schema.String })
    })))(metadata?.[1])
    if (
      Option.isSome(installed) && installed.value.origins.home === origin && installed.value.origins.api === sibling
    ) {
      api = sibling
    }
  }
  return api
}
