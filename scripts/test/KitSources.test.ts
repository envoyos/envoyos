import { assert, it } from "@effect/vitest"

import { kitFiles } from "../web/KitSources.ts"

it("lists the kit files an app reaches through static and dynamic imports, and no others", () => {
  const sources = new Map([
    [
      "apps/home/src/client.tsx",
      "import { Button } from \"@envoyos/ui/button\"\nconst dialog = () => import(\"@envoyos/ui/dialog\")"
    ],
    ["apps/home/src/types.ts", "import type { TableProps } from \"@envoyos/ui/table\""],
    ["packages/ui/src/button.tsx", "export const Button = () => null"],
    ["packages/ui/src/dialog.tsx", "import { cn } from \"./lib/cn.ts\""],
    ["packages/ui/src/lib/cn.ts", "export const cn = () => \"\""],
    ["packages/ui/src/table.tsx", "export type TableProps = {}"]
  ])

  assert.deepStrictEqual(kitFiles(sources, new Map([["@envoyos/ui", "packages/ui"]]), "home"), [
    "packages/ui/src/button.tsx",
    "packages/ui/src/dialog.tsx",
    "packages/ui/src/lib/cn.ts"
  ])
})
