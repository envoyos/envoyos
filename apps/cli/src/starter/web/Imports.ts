/**
 * Import blocks for the web templates. Some imports exist in one mode only, so each template lists its imports and
 * this module orders them the way dprint does.
 * @stability unstable
 * @since 0.0.1
 */

const specifier = (line: string) => line.slice(line.lastIndexOf(" from ") + 7, -1).toLowerCase()

const group = (lines: ReadonlyArray<string | false>) =>
  lines
    .filter((line) => line !== false)
    .sort((left, right) => specifier(left) < specifier(right) ? -1 : specifier(left) > specifier(right) ? 1 : 0)
    .join("\n")

/**
 * The external group, a blank line and the local group. A `false` entry is an import the current mode leaves out.
 * @internal
 */
export const imports = (external: ReadonlyArray<string | false>, local: ReadonlyArray<string | false> = []) =>
  [group(external), group(local)].filter((block) => block !== "").join("\n\n") + "\n"

/**
 * The kit's button with `--system`, or the generated plain button that takes the same props.
 * @internal
 */
export const button = (system: boolean, root: string) =>
  ({
    external: system && "import { Button } from \"@envoyos/ui/button\"",
    local: !system && "import { Button } from \"" + root + "components/Button.tsx\""
  }) as const
