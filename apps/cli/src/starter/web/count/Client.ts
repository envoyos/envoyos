/**
 * The generated `web/src/client.tsx` of a static app. A single screen needs no router.
 * @stability unstable
 * @since 0.0.1
 */
import { imports } from "../Imports.ts"

/**
 * The generated `web/src/client.tsx` of the one-screen word counter. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const countClient = (name: string, system: boolean) =>
  imports(
    [
      system && "import { initializeTheme } from \"@envoyos/ui/theme-preference\"",
      "import { StrictMode } from \"react\"",
      "import { createRoot } from \"react-dom/client\""
    ],
    ["import { CountScreen } from \"./features/count/screens/CountScreen.tsx\""]
  ) +
  `import "./style.css"
${system ? "\ninitializeTheme()\n" : ""}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold break-words">{${JSON.stringify(name)}}</h1>
      <CountScreen />
    </main>
  </StrictMode>
)
`
