/**
 * Breadcrumb example: a trail over a folder list, where each level goes back up the tree.
 * @stability unstable
 * @since 0.0.1
 */
import { Fragment, type MouseEvent, useState } from "react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@envoyos/ui/breadcrumb"
import { ChevronRightIcon, FileTextIcon, FolderIcon, HouseIcon } from "@envoyos/ui/icons"

interface Folder {
  readonly name: string
  readonly children?: ReadonlyArray<Folder>
}

const WEBSITE: Folder = {
  name: "Website",
  children: [{ name: "Pages", children: [{ name: "Pricing" }, { name: "Changelog" }] }, { name: "Settings" }]
}

const ROOT: Folder = {
  name: "Projects",
  children: [
    WEBSITE,
    { name: "Mobile app", children: [{ name: "Releases" }, { name: "Settings" }] },
    { name: "Design system", children: [{ name: "Tokens" }, { name: "Components" }] }
  ]
}

/**
 * A trail over a folder list, where each level goes back up the tree.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function FileBrowser() {
  const [trail, setTrail] = useState<ReadonlyArray<Folder>>([ROOT, WEBSITE])
  const here = trail.at(-1) ?? ROOT

  // The demo moves up in place; in an app, the href (or your router's link) does.
  const openLevel = (event: MouseEvent<HTMLAnchorElement>, depth: number) => {
    event.preventDefault()
    setTrail(trail.slice(0, depth + 1))
  }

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
                  (
                    <BreadcrumbLink
                      href="#basic"
                      onClick={(event) => openLevel(event, depth)}
                      className="inline-flex items-center gap-1.5"
                    >
                      {depth === 0 ? <HouseIcon aria-hidden="true" className="size-3.5" /> : null}
                      {folder.name}
                    </BreadcrumbLink>
                  )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <ul className="overflow-hidden rounded-xl bg-bg shadow-card">
        {(here.children ?? []).map((folder) => {
          const count = folder.children?.length ?? 0

          return (
            <li key={folder.name} className="[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]">
              <button
                type="button"
                onClick={() => setTrail([...trail, folder])}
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
        })}
        {here.children === undefined ?
          <li className="flex h-11 items-center justify-center text-sm text-fg-muted">This page has no subpages</li> :
          null}
      </ul>
    </div>
  )
}
