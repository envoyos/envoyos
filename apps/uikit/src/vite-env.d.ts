/// <reference types="vite/client" />

/**
 * A catalog example: the component, and its source without the module TSDoc as `source`. The
 * `workspace-page-metadata` plugin in `vite.config.ts` builds it.
 */
declare module "*.tsx?example" {
  import type { ComponentType } from "react"

  const Example: ComponentType
  export default Example
  export const source: string
}
