import { AppLabel, AppMark, appNames } from "@envoyos/react-host/AppLabel"
import { ProviderMark, providerNames } from "@envoyos/ui/provider-mark"
import { ViewIcon, viewIcons } from "@envoyos/ui/view-icon"
import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"
export const meta: PageMeta = {
  title: "App and provider icons",
  group: "Display",
  lead: "Local artwork for apps, accounts and connected services."
}
export default function MarksPage() {
  return (
    <>
      <Section title="Applications">
        <Preview code={"<AppMark app=\"drive\" large />\n<AppLabel app=\"drive\" />"}>
          {[...appNames, "custom-app"].map((app) => (
            <div key={app} className="flex min-w-24 flex-col items-center gap-3 text-xs">
              <AppMark app={app} large />
              <AppLabel app={app} />
            </div>
          ))}
        </Preview>
      </Section>
      <Section title="Providers">
        <Preview code={"<ProviderMark provider=\"github\" />"}>
          {[...providerNames, "other"].map((provider) => (
            <div className="flex min-w-28 items-center gap-2 text-xs" key={provider}>
              <ProviderMark provider={provider} />
              {provider}
            </div>
          ))}
        </Preview>
      </Section>
      <Section title="View controls">
        <Preview code={"<ViewIcon name=\"board\" size={16} />"}>
          {viewIcons.map((name) => (
            <div key={name} className="flex min-w-24 items-center gap-2 text-xs">
              <ViewIcon name={name} />
              {name}
            </div>
          ))}
        </Preview>
      </Section>
    </>
  )
}
