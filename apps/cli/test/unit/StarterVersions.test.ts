/**
 * Generated apps pin the versions the workspace builds and tests with. A starter on an older Effect than the
 * published runtime installs two copies of the platform packages, and its server never answers.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"

import { project } from "../../src/starter/Project.ts"

const workspaceVersions = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.resolve(import.meta.dirname, "..", "..", "..", "..")
  const versions = new Map<string, Set<string>>()
  const add = (name: string, version: string) => versions.set(name, (versions.get(name) ?? new Set()).add(version))

  const catalog = (yield* fs.readFileString(path.join(root, "pnpm-workspace.yaml"))).split(/^catalog:\n/m)[1] ?? ""
  for (const [, name, version] of catalog.matchAll(/^ {2}"?([^":\s]+)"?: "?(\d[^"\s]*)"?$/gm)) add(name!, version!)

  const manifests = [path.join(root, "package.json"), path.join(root, "scripts", "package.json")]
  for (const group of ["apps", "core", "packages"]) {
    for (const entry of yield* fs.readDirectory(path.join(root, group))) {
      const manifest = path.join(root, group, entry, "package.json")
      if (yield* fs.exists(manifest)) manifests.push(manifest)
    }
  }

  for (const manifest of manifests) {
    const json = JSON.parse(yield* fs.readFileString(manifest))
    for (const field of ["dependencies", "devDependencies"]) {
      for (const [name, version] of Object.entries<string>(json[field] ?? {})) {
        if (/^\d/.test(version)) add(name, version)
      }
    }
  }

  return versions
})

layer(NodeServices.layer)("Starter versions", (it) => {
  it.effect("pins the workspace version of every dependency the workspace also uses", () =>
    Effect.gen(function*() {
      const versions = yield* workspaceVersions

      for (const mode of ["system", "custom", "headless"] as const) {
        const generated = JSON.parse(project("notes", "Notes", mode)["package.json"])

        for (const [name, version] of Object.entries<string>({
          ...generated.dependencies,
          ...generated.devDependencies
        })) {
          const known = versions.get(name)
          if (name.startsWith("@envoyos/") || known === undefined) continue

          assert.isTrue(known.has(version), name + " " + version + " is not a workspace version: " + [...known])
        }
      }
    }))
})
