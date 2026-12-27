/**
 * Installed apps, personal shortcuts and folders share a single desktop layout.
 * @stability unstable
 * @since 0.0.1
 */
import { AppArtwork } from "@envoyos/react-host/AppArtwork"
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { Button } from "@envoyos/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { FieldLabel } from "@envoyos/ui/field"
import { Form, FormField, FormFieldError } from "@envoyos/ui/form"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  CheckIcon,
  ChevronLeftIcon,
  EllipsisIcon,
  EyeIcon,
  EyeOffIcon,
  FolderPlusIcon,
  ImageIcon,
  Link2,
  PencilIcon,
  PinIcon,
  PlusIcon,
  Trash2Icon
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { SearchField } from "@envoyos/ui/search-field"
import { useState } from "react"

import { type Desktop, safeLink, tileOf } from "../model/desktop.ts"
import { Picture } from "./Picture.tsx"

const card = "panel-surface divide-y divide-divider overflow-hidden rounded-xl bg-panel shadow-card"

interface LibraryProps {
  desktop: Desktop
  preview: boolean
  folder: string | null
  openFolder: (id: string) => void
  edit: (id: string, parent?: string | null) => void
  links: ReadonlyArray<{ name: string; href: string }>
}

function add(desktop: Desktop, name: string, href: string, parent: string | null) {
  const { items, parents } = desktop.layout
  const id = "user:" + crypto.randomUUID()

  desktop.update({
    items: [...items, { id, name, href, folder: !href }],
    parents: href && parent ? { ...parents, [id]: parent } : parents
  })
}

/** @internal */
export function Library({ desktop, preview, folder, openFolder, edit, links }: LibraryProps) {
  const scope = useHomeScope()
  const [customize, select] = useState("")
  const [deleting, confirm] = useState("")
  const [error, fail] = useState("")
  const { layout, apps, dock, update } = desktop
  const folders = apps.filter((app) => app.folder)
  const [query, search] = useState("")
  const named = (item: { readonly name: string }) => item.name.toLowerCase().includes(query.trim().toLowerCase())
  const contents = (folder ? apps.filter((app) => layout.parents[app.id] === folder) : apps).filter(named)
  const quick = links.filter(named)
  const pinned = dock.slice(0, 5)

  function move(id: string, destination?: string) {
    const parents = { ...layout.parents }
    if (destination) parents[id] = destination
    else delete parents[id]

    update({ parents, hidden: layout.hidden.filter((key) => key !== id) })
  }

  function remove(id: string) {
    try {
      ;(preview ? sessionStorage : localStorage).removeItem("home.picture." + scope + ".icon." + id)
      fail("")
    } catch {
      fail("The shortcut was deleted but its icon could not be cleared from this device.")
    }

    const names = { ...layout.names }
    const cells = { ...layout.cells }
    const parents = { ...layout.parents }
    delete names[id]
    delete cells[id]
    delete parents[id]

    for (const key of Object.keys(parents)) {
      if (parents[key] === id) delete parents[key]
    }

    const remaining = layout.dock.filter((key) => key !== id)

    update({
      names,
      cells,
      parents,
      items: layout.items.filter((item) => item.id !== id),
      hidden: layout.hidden.filter((key) => key !== id),
      dock: layout.dock.length && !remaining.length ? [""] : remaining
    })
    confirm("")
  }

  return (
    <div className="grid grid-cols-1 gap-4 p-4 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        {folder
          ? (
            <Button variant="ghost" onClick={() => openFolder("")}>
              <ChevronLeftIcon />All apps
            </Button>
          )
          : (
            <>
              <SearchField
                className="min-w-40 flex-1"
                aria-label="Search applications"
                placeholder="Search applications"
                value={query}
                onChange={(event) => search(event.target.value)}
              />
              <Button variant="secondary" onClick={() => edit("new:folder")}>
                <FolderPlusIcon />New folder
              </Button>
            </>
          )}
        <Button className={folder ? "ml-auto" : ""} variant="secondary" onClick={() => edit("new:link", folder)}>
          <PlusIcon />New shortcut
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-danger-fg">{error}</p>}
      {contents.length > 0 && (
        <ul
          aria-label={folder ? "Folder contents" : "Apps and shortcuts"}
          className={card}
        >
          {contents.map((app) => {
            const { id, name, href } = app
            const parent = folders.find((item) => item.id === layout.parents[id])
            const hidden = layout.hidden.includes(id)
            const inDock = pinned.some((item) => item.id === id)
            const first = pinned[0]
            const label = app.folder ? "Folder" : parent?.name ?? URL.parse(href, location.href)?.host
            const identity = (
              <>
                <span className="size-9 shrink-0">
                  <AppArtwork id={tileOf(app)} name={name} src={app.src} />
                </span>
                <span className="grid gap-0.5 min-w-0">
                  <span className="truncate font-medium">{name}</span>
                  <span className="truncate text-xs text-fg-muted">{label}{hidden ? " (hidden)" : null}</span>
                </span>
              </>
            )
            const row =
              "focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1.5 py-1.5 text-left hover:bg-hover"
            return (
              <li key={id} className="py-1 pr-2 pl-1.5">
                <div className="flex items-center gap-2">
                  {app.folder
                    ? (
                      <Button variant="unstyled" size="custom" className={row} onClick={() => openFolder(id)}>
                        {identity}
                      </Button>
                    )
                    : <a className={row} href={href}>{identity}</a>}
                  {!app.folder && (
                    <IconButton
                      aria-label={(inDock ? "Unpin " : "Pin ") + name}
                      aria-pressed={inDock}
                      className="aria-pressed:bg-transparent aria-pressed:text-accent"
                      onClick={() => desktop.pin(id)}
                    >
                      <PinIcon size={16} />
                    </IconButton>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger variant="ghost" size="icon" aria-label={"Actions for " + name}>
                      <EllipsisIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem icon={<PencilIcon />} onSelect={() => edit(id)}>Rename</DropdownMenuItem>
                      <DropdownMenuItem icon={<ImageIcon />} onSelect={() => select(customize === id ? "" : id)}>
                        {customize === id ? "Close icon settings" : "Customize icon"}
                      </DropdownMenuItem>
                      {!app.folder && first?.id !== id && (
                        <DropdownMenuItem
                          icon={<PinIcon />}
                          onSelect={() => inDock && first ? desktop.reorder(id, first.id) : desktop.pin(id)}
                        >
                          Pin first
                        </DropdownMenuItem>
                      )}
                      {parent || hidden
                        ? (
                          <DropdownMenuItem icon={<EyeIcon />} onSelect={() => move(id)}>
                            Show on desktop
                          </DropdownMenuItem>
                        )
                        : (
                          <DropdownMenuItem
                            icon={<EyeOffIcon />}
                            onSelect={() => update({ hidden: [...layout.hidden, id] })}
                          >
                            Hide from desktop
                          </DropdownMenuItem>
                        )}
                      {!app.folder && folders.some((item) => item !== parent) && (
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger>Move to folder</DropdownMenuSubTrigger>
                          <DropdownMenuSubContent>
                            {folders.filter((item) => item !== parent).map((item) => (
                              <DropdownMenuItem key={item.id} onSelect={() => move(id, item.id)}>
                                <span className="truncate">{item.name}</span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>
                      )}
                      {layout.items.some((item) => item.id === id) && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive icon={<Trash2Icon />} onSelect={() => confirm(id)}>
                            Delete {app.folder ? "folder" : "shortcut"}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {customize === id && (
                  <div className="flex flex-wrap items-center gap-2 px-1 py-2">
                    <Picture id={"icon." + id} preview={preview} change={(value) => desktop.refreshIcon(id, value)} />
                    <Button variant="ghost" onClick={() => select("")}>Done</Button>
                  </div>
                )}
                {deleting === id && (
                  <div className="flex flex-wrap items-center gap-2 px-1 py-2 text-xs">
                    <span className="mr-auto">
                      {app.folder ? "Items return to the desktop." : "Delete this shortcut?"}
                    </span>
                    <Button variant="ghost" onClick={() => confirm("")}>Cancel</Button>
                    <Button variant="danger" onClick={() => remove(id)}>Delete</Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {!contents.length && !(query && quick.length) && (
        <p className="py-8 text-center text-fg-muted">
          {query
            ? "No application matches “" + query.trim() + "”."
            : "Create a shortcut or move an app here from All apps."}
        </p>
      )}
      {!folder && quick.length > 0 && (
        <section className="grid gap-2.5">
          <h3 className="px-1 font-medium text-ink">Quick links</h3>
          <div className={card}>
            {quick.map(({ href, name }) => {
              const target = safeLink(URL.parse(href, location.href)?.href ?? "")
              if (!target) return null
              const existing = apps.find((item) => item.href === target)
              const visible = existing && !layout.hidden.includes(existing.id) && !layout.parents[existing.id]

              return (
                <div key={name + href} className="flex min-h-11 items-center gap-2 pr-3 pl-1.5">
                  <a
                    href={target}
                    className="focus-ring flex min-w-0 flex-1 items-center gap-2 rounded-md p-2 hover:bg-hover"
                  >
                    <Link2 size={16} className="shrink-0 text-icon" />
                    <span className="truncate">{name}</span>
                  </a>
                  {visible
                    ? (
                      <span className="flex items-center gap-1 text-xs text-fg-muted">
                        <CheckIcon size={14} />On desktop
                      </span>
                    )
                    : (
                      <Button
                        variant="secondary"
                        onClick={() => existing ? move(existing.id) : add(desktop, name, target, null)}
                      >
                        Add to desktop
                      </Button>
                    )}
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

interface EditProps {
  desktop: Desktop
  id: string
  folder?: string | null
  done: () => void
}

/** @internal */
export function EditShortcut({ desktop, id, folder, done }: EditProps) {
  const item = desktop.apps.find((app) => app.id === id)
  const link = id === "new:link"
  const [error, fail] = useState("")

  if (!item && !link && id !== "new:folder") {
    return <p role="status" className="p-5 text-sm text-fg-muted">This item is no longer available.</p>
  }

  return (
    <Form
      key={id}
      className="mx-auto grid max-w-md gap-4 p-5 text-[13px]"
      onSubmit={(values) => {
        const name = String(values.name ?? "").trim()
        const href = link ? safeLink(String(values.address ?? "").trim()) : ""

        if (!name) return fail("Enter a name.")
        if (link && !href) return fail("Use an HTTP or HTTPS address without credentials.")

        if (item) desktop.update({ names: { ...desktop.layout.names, [id]: name } })
        else add(desktop, name, href, folder ?? null)
        done()
      }}
    >
      <FormField name="name">
        <FieldLabel>Name</FieldLabel>
        <Input
          name="name"
          defaultValue={item?.name ?? ""}
          maxLength={80}
          placeholder={link ? "My shortcut" : "Name"}
          required
        />
        <FormFieldError />
      </FormField>
      {link && (
        <FormField name="address">
          <FieldLabel>Address</FieldLabel>
          <Input
            name="address"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://example.com"
            maxLength={2048}
            required
          />
          <FormFieldError />
        </FormField>
      )}
      {error && <p role="alert" className="text-xs text-danger-fg">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={done}>Cancel</Button>
        <Button type="submit" variant="primary">{item ? "Save" : "Create"}</Button>
      </div>
    </Form>
  )
}
