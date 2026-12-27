/**
 * Independent static documents for the launcher and internal examples.
 * @stability unstable
 * @since 0.0.1
 */
import { assetDelivery } from "@envoyos/runtime/Server"
import { Config, Console, Effect, Schema } from "effect"
import { resolve } from "node:path"
import { build } from "vite"

import { type Landing, landingCost } from "./Budget.ts"
import { explain } from "./Explain.ts"
import { layoutFailures, type LayoutRule } from "./LayoutScreens.ts"

/**
 * A web app did not build, or a landing broke its budget. `failures` lists every broken check.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class WebBuildFailed extends Schema.TaggedError<WebBuildFailed>("@envoyos/scripts/web/WebBuildFailed")(
  "WebBuildFailed",
  {
    message: Schema.String,
    failures: Schema.Array(Schema.String)
  }
) {}

/**
 * Builds only the UI kit catalog, since the live checkout serves Home, Console and Share through Vite.
 * @internal
 */
export const buildKit = Effect.tryPromise(() => build({
  root: "apps/uikit",
  configFile: "apps/uikit/vite.config.ts"
})).pipe(Effect.asVoid)

// The landing routes of each app, the single source for the budget and for the documents `assetDelivery` writes. A
// landing's chunks and their static imports count, because the browser needs them before the route renders. TanStack
// splits route files into `?tsr-split` modules, which count as their file. Limits are compressed bytes of the document,
// JavaScript and CSS. A landing chunk the document does not preload fails the build. Raise a limit only with a measured
// reason. Each limit is the measured landing rounded up to the next KiB (22 December 2026, after phase 15). Phase 14's
// kit fixes added the theme boot script, control-size tokens, the hold-to-confirm path and status tokens. Phase 15 added
// the one shared formatter to Home and Share, the kit sidebar and toaster to Console before sign-in, and split Home's
// recovery codes and pairing review out of `/auth`, which leaves five more shared chunks on Home `/`. Home and Console
// stay above their 150 KiB and 250 KiB goals, held by React, the Effect runtime with Schema, and the kit form and motion
// code. Phase 16 raised Home `/auth` by 2 KiB (typed terminal schemas) and Share by 2 KiB (browser telemetry). Phase 17
// moved Home's API reads to endpoint callers, which left out the typed client and every API group: Home `/` fell by
// 37 KiB and `/auth` by 4 KiB, which now loads two small protocol chunks of its own. Per-landing chunk groups and
// inlined common chunks made every landing larger, so Home keeps the automatic chunks. Phase 18 gave Home lazy push
// settings, which read the channel contracts that sign-in reads for invitation mailboxes. Those contracts now sit in a
// shared chunk of their own, so `/auth` loads the same code in one more file: 251 B more (23 December 2026). Phase 18's
// intent page and signed-in layout made Home's pages siblings that share the session code, so the automatic chunks
// split it across more files. No chunk grouping we tried made a landing smaller, so Home is locked at its measured size:
// `/` 486,242 B in 24 files, `/auth` 309,547 B in 14 files (23 December 2026). The activity page shares the kit icons
// and some API schemas with the landings, which now load them as two more chunks: `/` 486,550 B in 26 files, `/auth`
// 309,524 B in 15 files (23 December 2026). The first-run setup frame and confirming a sign-in in place put `/auth` at
// 318,949 B in 17 files (28 December 2026). The redesigned widgets add their styles to the one stylesheet both landings
// load, which puts `/auth` at 320,060 B. Their renderers load per family, and `/` is down to 433,702 B in 21 files
// (28 December 2026).
const landings = {
  home: [
    {
      route: "/",
      document: "index.html",
      modules: ["src/routes/__root.tsx", "src/routes/_app.tsx", "src/routes/_app/index.tsx"],
      bytes: 435200,
      files: 21
    },
    {
      route: "/auth",
      document: "auth.html",
      modules: ["src/routes/__root.tsx", "src/routes/auth.tsx"],
      bytes: 320512,
      files: 17
    }
  ],
  console: [
    { route: "before sign-in", document: "index.html", modules: [], bytes: 203776, files: 2 },
    {
      route: "/",
      document: "index.html",
      modules: ["src/App.tsx", "src/routes/__root.tsx", "src/routes/_app.tsx", "src/routes/_app/index.tsx"],
      bytes: 546816,
      files: 13
    }
  ],
  share: [{ route: "/", document: "index.html", modules: ["src/client.tsx"], bytes: 235520, files: 2 }],
  uikit: [{ route: "/", document: "index.html", modules: [], bytes: 290816 }]
} satisfies Record<string, ReadonlyArray<Landing>>

type WebApp = keyof typeof landings

// Page code that a layout or landing loads ships with every page that never uses it. Console's `_app` still carries
// each route's loader atoms, because the router keeps loaders in the route tree (A19-02).
const layoutRules: Partial<Record<WebApp, ReadonlyArray<LayoutRule>>> = {
  console: [
    {
      layout: "src/routes/_app.tsx",
      name: "page screens",
      leaks: /^src\/features\/(?:data|settings)\/screens\//,
      known: []
    },
    {
      layout: "src/routes/_app.tsx",
      name: "page atoms",
      leaks: /^src\/features\/(?!home\/|shell\/)[^/]+\/atoms\//,
      known: [
        "src/features/activity/atoms/",
        "src/features/intelligence/atoms/",
        "src/features/platform/atoms/"
      ]
    }
  ],
  home: [
    {
      layout: "src/routes/_app/index.tsx",
      name: "native widget renderers",
      leaks: /^src\/features\/widgets\/native\/(?!catalog\.tsx$|types\.ts$)/,
      known: [
        "src/features/widgets/native/FeedSettings.tsx",
        "src/features/widgets/native/Media.tsx",
        "src/features/widgets/native/NativeCard.tsx",
        "src/features/widgets/native/NativeSettings.tsx",
        "src/features/widgets/native/feeds.ts",
        "src/features/widgets/native/location.ts"
      ]
    }
  ]
}

const isWebApp = (name: string): name is WebApp => Object.hasOwn(landings, name)

// Each document preloads the union of its landings' modules. Console's signed-out visitor fetches the signed-in shell it
// needs right after sign-in.
const documents = (rows: ReadonlyArray<Landing>) => {
  const modules: Record<string, Array<string>> = {}
  for (const row of rows) modules[row.document] = [...new Set([...modules[row.document] ?? [], ...row.modules])]
  return modules
}

// Builds one app and measures its landings. Returns the printed rows and the failures, so apps can build at once and
// still report in a fixed order.
const buildApp = Effect.fnUntraced(function*(
  name: WebApp,
  settings: { readonly releaseKey: string; readonly preview: boolean; readonly explain: boolean }
) {
  const appLandings: ReadonlyArray<Landing> = landings[name]
  const rows: Array<string> = []
  const failures: Array<string> = []
  const result = yield* Effect.tryPromise(() => build({
    // `previewBundle` emits the preview in any mode but `production`.
    mode: settings.preview ? "preview" : "production",
    define: name === "home" ? { __WALLPAPER_RELEASE_KEY__: JSON.stringify(settings.releaseKey) } : {},
    plugins: name === "uikit" ? [] : [assetDelivery({ landings: documents(appLandings) })],
    root: "apps/" + name,
    configFile: "apps/" + name + "/vite.config.ts"
  }))

  if (!("output" in result)) {
    const failure = "apps/" + name + "/vite.config.ts must produce one build"
    return yield* new WebBuildFailed({ message: "Change " + failure + ".", failures: [failure] })
  }

  for (const rule of layoutRules[name] ?? []) {
    for (const failure of layoutFailures(result.output, resolve("apps/" + name), rule)) {
      failures.push(name + " " + failure)
    }
  }

  for (const landing of appLandings) {
    const cost = landingCost(result.output, landing, resolve("apps/" + name))
    const waves = cost.late.length ? 2 : 1
    const label = name + " " + landing.route
    rows.push(
      label + " (" + landing.document + "): " + cost.bytes + " bytes compressed, limit " + landing.bytes + ", " +
        cost.files.length + " files" + (landing.files ? ", limit " + landing.files : "") + ", " + waves +
        (waves === 1 ? " wave" : " waves")
    )
    if (settings.explain) {
      const shares = explain(result.output, cost.files, resolve("apps/" + name))
      const table = (title: string, lines: ReadonlyArray<{ readonly name: string; readonly bytes: number }>) =>
        "  " + title + ":\n" + lines.map((line) => "    " + String(line.bytes).padStart(7) + " " + line.name).join("\n")

      rows.push(table("largest packages", shares.packages) + "\n" + table("largest modules", shares.modules))
    }

    if (cost.bytes > landing.bytes) failures.push(label + " exceeds its compressed budget: " + cost.bytes)
    if (landing.files && cost.files.length > landing.files) {
      failures.push(label + " loads " + cost.files.length + " files, limit " + landing.files)
    }
    if (cost.missing.length) {
      failures.push(label + " names modules no chunk holds: " + cost.missing.join(", "))
    }
    if (cost.late.length) {
      failures.push(label + " loads chunks in a second wave: " + cost.late.join(", "))
    }
  }

  return { rows, failures }
})

/**
 * How `buildSystem` builds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BuildOptions {
  /** Ship each app's preview bundle. Only loopback hosts can open it, so release images leave it out. */
  readonly preview: boolean
  /** Fail on a broken check. Without it the rows and failures print and the build succeeds. */
  readonly enforce: boolean
}

/**
 * Build each app, then check every landing's compressed bytes, files and request waves before staging local sites.
 * Every landing is measured and printed before the build fails, so one report shows every row. The apps build at once.
 * `WEB_APPS` (for example `console,home`) builds only those apps, for a faster loop while changing one of them.
 * `WEB_EXPLAIN=1` prints each landing's largest packages and modules in estimated compressed bytes. A run
 * that does not enforce its checks prints each failure and succeeds, so a budget breach never blocks local development.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const buildSystem = Effect.fnUntraced(function*(options: BuildOptions) {
  const releaseKey = yield* Config.String("RELEASE_PUBLIC_KEY").pipe(Config.withDefault(""))
  const chosen = yield* Config.String("WEB_APPS").pipe(Config.withDefault(""))
  const apps = Object.keys(landings)
  const names = chosen ? chosen.split(",").map((name) => name.trim()) : apps
  const unknown = names.filter((name) => !isWebApp(name))
  if (unknown.length) {
    return yield* new WebBuildFailed({
      message: "WEB_APPS names unknown apps: " + unknown.join(", ") + ". Choose from " + apps.join(", ") + ".",
      failures: unknown
    })
  }

  const explainLandings = yield* Config.Boolean("WEB_EXPLAIN").pipe(Config.withDefault(false))
  const settings = { releaseKey, preview: options.preview, explain: explainLandings }
  const reports = yield* Effect.forEach(names.filter(isWebApp), (name) => buildApp(name, settings), {
    concurrency: "unbounded"
  })

  for (const { rows } of reports) for (const row of rows) yield* Console.log(row)

  const failures = reports.flatMap(({ failures }) => failures)
  if (failures.length && !options.enforce) {
    yield* Console.warn("The web build failed its checks, which `pnpm build` enforces:\n" + failures.join("\n"))
    return
  }
  if (failures.length) {
    return yield* new WebBuildFailed({ message: "The web build failed its checks:\n" + failures.join("\n"), failures })
  }
})
