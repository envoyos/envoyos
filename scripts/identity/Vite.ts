/**
 * Browser assets served directly by the identity hosts.
 * @stability unstable
 * @since 0.0.1
 */
import type { BuildOptions } from "vite"

/**
 * The two hosts share an output directory and serve fixed script and stylesheet names.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export function identityBundle(name: "auth" | "share"): BuildOptions {
  return {
    outDir: "../server/dist/browser",
    emptyOutDir: false,
    rolldownOptions: { output: { codeSplitting: false } },
    lib: {
      entry: name === "auth" ? "src/auth.tsx" : "src/client.tsx",
      cssFileName: name,
      formats: ["es"],
      fileName: () => name + ".js"
    }
  }
}
