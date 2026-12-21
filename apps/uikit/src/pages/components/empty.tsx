import { Effect } from "effect"
import { useCallback, useMemo, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import {
  FileSpreadsheetIcon,
  FileTextIcon,
  FolderIcon,
  FolderOpenIcon,
  ImageIcon,
  PlusIcon,
  SearchIcon,
  UnplugIcon,
  UploadIcon
} from "@envoyos/ui/icons"
import { IllustrationProjects } from "@envoyos/ui/illustrations/workspace"
import { InputClear, InputGroup, InputGroupInput, InputIcon } from "@envoyos/ui/input"
import { toast } from "@envoyos/ui/toast"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { PROJECTS } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Empty",
  group: "Feedback",
  order: 6,
  lead: "Shows the next step when there is nothing yet."
}

const ROW = "flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"

const wait = (ms: number) => Effect.runPromise(Effect.sleep(ms))

interface Listed {
  readonly id: string
  readonly name: string
  readonly description: string
}

function Projects() {
  const [projects, setProjects] = useState<ReadonlyArray<Listed>>([])
  const create = useCallback(() => {
    setProjects((list) => [
      ...list,
      { id: `new-${list.length}`, name: `Untitled project ${list.length + 1}`, description: "Just created" }
    ])
    toast.success("Project created")
  }, [])
  const importProjects = useCallback(async () => {
    await wait(1200)
    setProjects(PROJECTS.slice(0, 3))
    toast.success("3 projects imported", { description: "From the Acme Inc. export." })
  }, [])
  const clear = useCallback(() => setProjects([]), [])
  const actions = useMemo(
    () => (
      <>
        <Button onClick={create}>
          <PlusIcon aria-hidden="true" />
          New project
        </Button>
        <Button variant="secondary" onClick={importProjects}>
          <UploadIcon aria-hidden="true" />
          Import
        </Button>
      </>
    ),
    [create, importProjects]
  )

  if (projects.length === 0) {
    return (
      <Empty
        illustration={<IllustrationProjects />}
        title="Projects"
        description="Group related tasks and documents in a project."
        actions={actions}
      />
    )
  }
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <ul className="overflow-hidden rounded-lg bg-bg shadow-card">
        {projects.map((project) => (
          <li key={project.id} className={ROW}>
            <FolderIcon aria-hidden="true" className="size-[18px] shrink-0 text-icon" />
            <span className="min-w-0 flex-1 truncate font-medium">{project.name}</span>
            <span className="shrink-0 truncate text-sm text-fg-muted">{project.description}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-2">
        <Button variant="secondary" onClick={create}>
          <PlusIcon aria-hidden="true" />
          New project
        </Button>
        <Button variant="ghost" onClick={clear}>
          Clear all
        </Button>
      </div>
    </div>
  )
}

const FOLDER = <FolderIcon />

const SYNCED = [
  { name: "Brand guidelines.pdf", size: "4.2 MB", icon: <FileTextIcon aria-hidden="true" /> },
  { name: "Q3 budget.xlsx", size: "312 KB", icon: <FileSpreadsheetIcon aria-hidden="true" /> },
  { name: "Launch hero.png", size: "1.8 MB", icon: <ImageIcon aria-hidden="true" /> }
] as const

function SyncedFiles() {
  const [connected, setConnected] = useState(false)
  const connect = useCallback(async () => {
    await wait(1200)
    setConnected(true)
    toast.success("Folder connected", { description: "Design, 3 files synced." })
  }, [])
  const disconnect = useCallback(() => setConnected(false), [])
  const action = useMemo(
    () => (
      <Button variant="outline" onClick={connect}>
        <FolderOpenIcon aria-hidden="true" />
        Choose a folder
      </Button>
    ),
    [connect]
  )

  if (!connected) {
    return (
      <Empty
        icon={FOLDER}
        title="No files synced"
        description="Choose a folder on this computer. Its files show up here and stay in sync."
        actions={action}
      />
    )
  }
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <ul className="overflow-hidden rounded-lg bg-bg shadow-hairline">
        {SYNCED.map((file) => (
          <li key={file.name} className={ROW}>
            <span className="grid shrink-0 place-items-center text-icon [&_svg]:size-[18px]">{file.icon}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
            <span className="shrink-0 text-sm text-fg-muted">{file.size}</span>
          </li>
        ))}
      </ul>
      <Button variant="ghost" className="self-center" onClick={disconnect}>
        <UnplugIcon aria-hidden="true" />
        Disconnect folder
      </Button>
    </div>
  )
}

const FILES = [
  "Annual report 2025.pdf",
  "Board deck, March.key",
  "Customer interviews.docx",
  "Hiring plan.xlsx",
  "Roadmap.md"
] as const

function SearchFiles() {
  const [query, setQuery] = useState("quarterly report")
  const clear = useCallback(() => setQuery(""), [])
  const matches = FILES.filter((file) => file.toLowerCase().includes(query.trim().toLowerCase()))
  const action = useMemo(
    () => (
      <Button variant="secondary" onClick={clear}>
        Clear search
      </Button>
    ),
    [clear]
  )
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <InputGroup>
        <InputIcon>
          <SearchIcon />
        </InputIcon>
        <InputGroupInput value={query} onValueChange={setQuery} placeholder="Search files" aria-label="Search files" />
        {query ? <InputClear /> : null}
      </InputGroup>
      {matches.length === 0 ?
        (
          <Empty
            title="No matches"
            description={`Nothing matches “${query.trim()}”. Try a different name or a shorter phrase.`}
            actions={action}
            className="w-full rounded-lg bg-bg-2 py-8 shadow-hairline"
          />
        ) :
        (
          <ul className="overflow-hidden rounded-lg bg-bg shadow-hairline">
            {matches.map((file) => (
              <li key={file} className={ROW}>
                <FileTextIcon aria-hidden="true" className="size-[18px] shrink-0 text-icon" />
                <span className="min-w-0 flex-1 truncate font-medium">{file}</span>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}

const PROPS = [
  { name: "title", type: "ReactNode", description: "What's missing, in a few words." },
  { name: "description", type: "ReactNode", description: "Only if the fix isn't obvious." },
  {
    name: "illustration",
    type: "ReactNode",
    description: "A drawing such as <IllustrationProjects />, with left-aligned copy, in a full-page state."
  },
  { name: "icon", type: "ReactNode", description: "An icon in a soft circle, where it helps." },
  { name: "actions", type: "ReactNode", description: "The next step." }
] as const

export default function EmptyPage() {
  return (
    <>
      <Section title="With actions">
        <Preview
          height="xl"
          code={`<Empty illustration={<IllustrationProjects />} title="Projects" description="Group related tasks and documents in a project." actions={<Button onClick={create}><PlusIcon /> New project</Button>} />`}
        >
          <Projects />
        </Preview>
      </Section>

      <Section title="With an icon">
        <Preview
          height="xl"
          code={`<Empty icon={<FolderIcon />} title="No files synced" description="…" actions={<Button variant="outline">Choose a folder</Button>} />`}
        >
          <SyncedFiles />
        </Preview>
      </Section>

      <Section title="Compact">
        <Preview
          height="lg"
          code={`<Empty title="No matches" description="…" actions={<Button onClick={clear}>Clear search</Button>} />`}
        >
          <SearchFiles />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
