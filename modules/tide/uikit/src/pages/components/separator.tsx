import { Avatar } from "@envoyos/tide-ui/avatar"
import { Button } from "@envoyos/tide-ui/button"
import { Separator } from "@envoyos/tide-ui/separator"
import { toast } from "@envoyos/tide-ui/toast"
import {
  BookOpenIcon,
  Building2Icon,
  CircleCheckIcon,
  CodeXmlIcon,
  HistoryIcon,
  KeyRoundIcon,
  MailIcon
} from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, type Member, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Separator",
  group: "Layout",
  order: 1,
  lead: "A hairline between groups. Use sparingly.",
  uses: ["@ui-sdk/react/separator"]
}

const GUILLERMO = TEAM[1] as Member

const withSso = () => toast("Redirecting to your identity provider")
const withPasskey = () => toast("Continuing with a passkey")
const withEmail = () =>
  toast.success("Check your inbox", { description: "We sent a sign-in link to guillermo@example.com" })

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Vertical takes the row's height."
  },
  { name: "label", type: "ReactNode", description: "Text in the middle of a horizontal rule." }
] as const

export default function SeparatorPage() {
  return (
    <>
      <Section title="Horizontal">
        <Preview code={`<Separator />`}>
          <div className="flex w-full max-w-[360px] flex-col gap-4 rounded-xl bg-bg p-5 shadow-card dark:bg-bg-2">
            <div className="flex items-center gap-3">
              <Avatar name={GUILLERMO.name} src={avatar(GUILLERMO.username)} />
              <span className="flex flex-col">
                <span className="font-semibold">{GUILLERMO.name}</span>
                <span className="text-sm text-fg-muted">{GUILLERMO.role}</span>
              </span>
            </div>
            <Separator />
            <span className="flex items-center gap-2 text-fg-muted">
              <CircleCheckIcon aria-hidden="true" className="size-4 text-icon" />
              24 tasks completed today
            </span>
          </div>
        </Preview>
      </Section>

      <Section title="Vertical">
        <Preview code={`<Separator orientation="vertical" />`}>
          <nav aria-label="Resources" className="flex h-6 items-center gap-4 text-sm">
            <a href="#vertical" className="flex items-center gap-1.5 text-fg-muted hover:text-fg focus-ring">
              <BookOpenIcon aria-hidden="true" className="size-4" />
              Docs
            </a>
            <Separator orientation="vertical" />
            <a href="https://github.com" className="flex items-center gap-1.5 text-fg-muted hover:text-fg focus-ring">
              <CodeXmlIcon aria-hidden="true" className="size-4" />
              GitHub
            </a>
            <Separator orientation="vertical" />
            <a href="#vertical" className="flex items-center gap-1.5 text-fg-muted hover:text-fg focus-ring">
              <HistoryIcon aria-hidden="true" className="size-4" />
              Changelog
            </a>
          </nav>
        </Preview>
      </Section>

      <Section title="With a label">
        <Preview code={`<Separator label="or" />`}>
          <div className="flex w-full max-w-[360px] flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Button variant="outline" block onClick={withSso}>
                <Building2Icon aria-hidden="true" />
                Continue with SSO
              </Button>
              <Button variant="outline" block onClick={withPasskey}>
                <KeyRoundIcon aria-hidden="true" />
                Continue with a passkey
              </Button>
            </div>
            <Separator label="or" />
            <Button block onClick={withEmail}>
              <MailIcon aria-hidden="true" />
              Email me a sign-in link
            </Button>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
