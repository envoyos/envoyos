import { Fragment, type MouseEvent, useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@envoyos/tide-ui/breadcrumb"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@envoyos/tide-ui/dropdown-menu"
import { toast } from "@envoyos/tide-ui/toast"
import { ChevronRightIcon, FileTextIcon, FolderIcon, HouseIcon } from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Breadcrumb",
  group: "Navigation",
  order: 3,
  lead: "Shows where you are in a tree of pages."
}

const FOLDER = <FolderIcon aria-hidden="true" />

const PROPS = [
  {
    name: "Breadcrumb",
    type: "nav",
    description: "Named “Breadcrumb” unless you pass aria-label."
  },
  { name: "BreadcrumbLink", type: "a", description: "A level you can go back to." },
  { name: "BreadcrumbPage", type: "span", description: "The current level, with aria-current." },
  { name: "BreadcrumbSeparator", type: "li", description: "A chevron, or your own children." },
  { name: "BreadcrumbEllipsis", type: "span", description: "Stands in for collapsed levels." }
] as const

interface Folder {
  readonly name: string
  readonly children?: ReadonlyArray<Folder>
}

const ROOT: Folder = {
  name: "Projects",
  children: [
    {
      name: "Website",
      children: [{ name: "Pages", children: [{ name: "Pricing" }, { name: "Changelog" }] }, { name: "Settings" }]
    },
    { name: "Mobile app", children: [{ name: "Releases" }, { name: "Settings" }] },
    { name: "Design system", children: [{ name: "Tokens" }, { name: "Components" }] }
  ]
}

const HIDDEN_LEVELS = ["Acme Inc.", "Finance", "2026"] as const

const openLevel = (value: string) => toast(`Opened ${value}`)

function Crumb({ folder, depth, onOpen }: {
  readonly folder: Folder
  readonly depth: number
  readonly onOpen: (depth: number) => void
}) {
  // The demo moves up in place; in an app, the href (or your router's link) does.
  const open = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onOpen(depth)
  }, [depth, onOpen])
  return (
    <BreadcrumbLink href="#basic" onClick={open} className="inline-flex items-center gap-1.5">
      {depth === 0 ? <HouseIcon aria-hidden="true" className="size-3.5" /> : null}
      {folder.name}
    </BreadcrumbLink>
  )
}

function FolderRow({ folder, onEnter }: { readonly folder: Folder; readonly onEnter: (folder: Folder) => void }) {
  const enter = useCallback(() => onEnter(folder), [folder, onEnter])
  const count = folder.children?.length ?? 0
  return (
    <li className="[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]">
      <button
        type="button"
        onClick={enter}
        disabled={count === 0}
        className="flex h-11 w-full items-center gap-3 px-4 text-start text-sm font-medium outline-none hover:bg-hover focus-ring disabled:hover:bg-transparent"
      >
        {count === 0 ?
          <FileTextIcon aria-hidden="true" className="size-4 text-icon" /> :
          <FolderIcon aria-hidden="true" className="size-4 text-icon" />}
        {folder.name}
        {count === 0 ?
          null :
          (
            <span className="ms-auto flex items-center gap-1 text-[13px] font-normal text-fg-subtle">
              {count} items
              <ChevronRightIcon aria-hidden="true" className="size-3.5" />
            </span>
          )}
      </button>
    </li>
  )
}

function FileBrowser() {
  const [trail, setTrail] = useState<ReadonlyArray<Folder>>(() => {
    const website = ROOT.children?.[0]
    return website ? [ROOT, website] : [ROOT]
  })
  const openDepth = useCallback((depth: number) => setTrail((current) => current.slice(0, depth + 1)), [])
  const enter = useCallback((folder: Folder) => setTrail((current) => [...current, folder]), [])
  const here = trail.at(-1) ?? ROOT

  return (
    <div className="flex w-full max-w-[420px] flex-col gap-3">
      <Breadcrumb>
        <BreadcrumbList>
          {trail.map((folder, depth) => (
            <Fragment key={trail.slice(0, depth + 1).map((level) => level.name).join("/")}>
              {depth > 0 ? <BreadcrumbSeparator /> : null}
              <BreadcrumbItem>
                {depth === trail.length - 1 ?
                  <BreadcrumbPage>{folder.name}</BreadcrumbPage> :
                  <Crumb folder={folder} depth={depth} onOpen={openDepth} />}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <ul className="overflow-hidden rounded-xl bg-bg shadow-card">
        {(here.children ?? []).map((folder) => <FolderRow key={folder.name} folder={folder} onEnter={enter} />)}
        {here.children === undefined ?
          <li className="flex h-11 items-center justify-center text-sm text-fg-muted">This page has no subpages</li> :
          null}
      </ul>
    </div>
  )
}

function CollapsedTrail() {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="#collapsed">Projects</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <DropdownMenu onAction={openLevel}>
            <DropdownMenuTrigger bare className="rounded-xs hover:bg-hover" aria-label="Show 3 hidden levels">
              <BreadcrumbEllipsis />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {HIDDEN_LEVELS.map((level) => (
                <DropdownMenuItem key={level} value={level} icon={FOLDER}>
                  {level}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink href="#collapsed">Invoices</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>INV-1042</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

export default function BreadcrumbDocs() {
  return (
    <>
      <Section title="Basic">
        <Preview
          code={`<Breadcrumb>
  <BreadcrumbList>
    <BreadcrumbItem><BreadcrumbLink href="/">Projects</BreadcrumbLink></BreadcrumbItem>
    <BreadcrumbSeparator />
    <BreadcrumbItem><BreadcrumbLink href="/website">Website</BreadcrumbLink></BreadcrumbItem>
    <BreadcrumbSeparator />
    <BreadcrumbItem><BreadcrumbPage>Settings</BreadcrumbPage></BreadcrumbItem>
  </BreadcrumbList>
</Breadcrumb>`}
        >
          <FileBrowser />
        </Preview>
      </Section>

      <Section title="Collapsed">
        <Preview
          height="sm"
          code={`<BreadcrumbItem>
  <DropdownMenu>
    <DropdownMenuTrigger bare aria-label="Show 3 hidden levels"><BreadcrumbEllipsis /></DropdownMenuTrigger>
    <DropdownMenuContent>…</DropdownMenuContent>
  </DropdownMenu>
</BreadcrumbItem>`}
        >
          <CollapsedTrail />
        </Preview>
      </Section>

      <Section title="Custom separator">
        <Preview height="sm" code={`<BreadcrumbSeparator>/</BreadcrumbSeparator>`}>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="#custom-separator">Acme</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator>/</BreadcrumbSeparator>
              <BreadcrumbItem>
                <BreadcrumbLink href="#custom-separator">Team</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator>/</BreadcrumbSeparator>
              <BreadcrumbItem>
                <Avatar size="xs" name="Lee Robinson" src={avatar("leerob")} />
                <BreadcrumbPage>Lee Robinson</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </Preview>
      </Section>

      <Section title="Long names">
        <Preview height="sm" code={`<BreadcrumbLink href="…">Quarterly planning and roadmap review</BreadcrumbLink>`}>
          <Breadcrumb className="w-full max-w-[280px]">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="#long-names">Projects</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="#long-names">
                  Quarterly planning and roadmap review for the whole company
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Notes from this week</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </Preview>
      </Section>

      <Section title="Parts">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
