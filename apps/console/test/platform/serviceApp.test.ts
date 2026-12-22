/**
 * Tests how Console names installed and static apps.
 */
import { assert, describe, it } from "@effect/vitest"
import type { Installed } from "@envoyos/api/Installations"
import { InstallationId } from "@envoyos/sdk/Identifiers"

import { serviceApp } from "../../src/features/platform/model/serviceApp.ts"

const installation: typeof Installed.Type = {
  id: InstallationId.make("b394fa28-c785-448d-a928-2069b6251a00"),
  slug: "journal",
  name: "My journal",
  defaultName: "Journal",
  nameLocked: false,
  canEnable: false,
  web: true,
  nameSource: "owner",
  origin: "https://journal.example.com",
  version: "1.2.0",
  publisher: "Studio North",
  status: "active",
  healthy: true,
  revision: 2,
  grants: [],
  required: [],
  optional: [],
  lastUsed: null
}

describe("serviceApp", () => {
  it("names an installed app by its installation and a static one by its slug", () => {
    const cases = [
      [{ app: "journal", installation }, { id: installation.id, slug: "journal", name: "My journal" }],
      [{ app: "tide" }, { id: "tide", slug: "tide", name: "Tide" }],
      // An installation that does not decode is treated as a static app, so its policy stays keyed by slug.
      [{ app: "drive", installation: { id: "drive" } }, { id: "drive", slug: "drive", name: "Drive" }]
    ] as const

    for (const [row, expected] of cases) {
      const { id, slug, name } = serviceApp(row)

      assert.deepStrictEqual({ id, slug, name }, expected)
    }
  })

  it("keeps the decoded installation for availability checks", () => {
    assert.deepStrictEqual(serviceApp({ app: "journal", installation }).installation, installation)
    assert.isUndefined(serviceApp({ app: "tide" }).installation)
  })
})
