import { assert, describe, it } from "@effect/vitest"

import { themeBootScript } from "../src/theme-boot.ts"

// The script runs before any module, so it is evaluated as the browser would, against a stand-in document.
const boot = (input: { readonly stored?: string; readonly defaultTheme?: string; readonly systemDark: boolean }) => {
  const classes = new Set<string>()
  const root = {
    dataset: { defaultTheme: input.defaultTheme } as Record<string, string | undefined>,
    style: { colorScheme: "" },
    classList: { toggle: (name: string, on: boolean) => on ? classes.add(name) : classes.delete(name) }
  }
  const storage = new Map(input.stored === undefined ? [] : [["workspace-theme", input.stored]])

  new Function("document", "localStorage", "matchMedia", themeBootScript())(
    { documentElement: root },
    { getItem: (key: string) => storage.get(key) ?? null },
    () => ({ matches: input.systemDark })
  )

  return { dark: classes.has("dark"), scheme: root.style.colorScheme, accent: root.dataset.accent }
}

describe("themeBootScript", () => {
  it("uses the installation default when nothing is stored", () => {
    assert.deepStrictEqual(boot({ defaultTheme: "dark", systemDark: false }), {
      dark: true,
      scheme: "dark",
      accent: "blue"
    })
  })

  it("prefers the stored choice over the installation default", () => {
    assert.isFalse(boot({ stored: "light", defaultTheme: "dark", systemDark: true }).dark)
  })

  it("follows the system when neither is set", () => {
    assert.isTrue(boot({ systemDark: true }).dark)
  })
})
