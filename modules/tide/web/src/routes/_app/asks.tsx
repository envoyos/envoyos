import { createFileRoute } from "@tanstack/react-router"
import { AsksScreen } from "../../features/ask/screens/AsksScreen.tsx"
import { pageTitle } from "../../lib/documentHead.ts"
import { appName } from "../../lib/identity.ts"

export const Route = createFileRoute("/_app/asks")({
  head: () => ({ meta: [{ title: pageTitle(`Ask ${appName}`) }] }),
  component: AsksScreen
})
