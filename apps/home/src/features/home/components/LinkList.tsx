/**
 * Links on a widget, each with the first letter of its name as a badge. A page's own icon would need a request to it.
 * @stability unstable
 * @since 0.0.1
 */

const badges = ["bg-sky-600", "bg-violet-600", "bg-rose-600", "bg-emerald-700", "bg-orange-700", "bg-teal-700"]

/** @internal */
export function LinkList({ links }: { links: ReadonlyArray<{ name: string; href: string }> }) {
  return (
    <div className="grid w-full grid-cols-1 gap-x-3 text-xs narrow:[&>:nth-child(n+4)]:hidden tall:flex-1 tall:content-start tall:text-[13px] wide:short:grid-cols-2">
      {links.map(({ name, href }, index) => (
        <a
          key={index}
          href={href}
          draggable={false}
          className="flex h-[26px] min-w-0 items-center gap-2 transition-opacity hover:opacity-70 tall:h-[35px]"
        >
          <span
            aria-hidden="true"
            className={"grid size-5 shrink-0 place-items-center rounded-md text-[11px] font-semibold text-white uppercase tall:size-6 tall:rounded-[7px] tall:text-xs " +
              badges[index % badges.length]}
          >
            {Array.from(name)[0]}
          </span>
          <span className="truncate" title={name}>{name}</span>
        </a>
      ))}
    </div>
  )
}
