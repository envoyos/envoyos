import { createFileRoute } from "@tanstack/react-router"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { telegramLinkAtom } from "../../../features/settings/atoms/settings.ts"
import { TelegramScreen } from "../../../features/settings/screens/TelegramScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/telegram")({
  head: () => ({ meta: [{ title: pageTitle("Telegram") }] }),
  loader: () => preload([telegramLinkAtom, settingsAtom, accountsAtom]),
  component: TelegramScreen
})
