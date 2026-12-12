import { createFileRoute } from "@tanstack/react-router"
import { storageAtom } from "../../../features/settings/atoms/settings.ts"
import { StorageScreen } from "../../../features/settings/screens/StorageScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/storage")({
  head: () => ({ meta: [{ title: pageTitle("Storage") }] }),
  loader: () => preload([storageAtom]),
  component: StorageScreen
})
