/**
 * Application artwork for Home shortcuts and the dock.
 * @stability unstable
 * @since 0.0.1
 */
import { brandImageAt, installation } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { type ReactNode, useId, useState } from "react"

function Tile({ colors, children }: {
  colors: readonly [string, string, string]
  children: ReactNode
}) {
  const paint = useId()
  const outline =
    "M32 3C44.5 3 50.8 3 55.9 8.1S61 19.5 61 32 61 50.8 55.9 55.9 44.5 61 32 61 13.2 61 8.1 55.9 3 44.5 3 32 3 13.2 8.1 8.1 19.5 3 32 3Z"
  return (
    <>
      <defs>
        <linearGradient id={paint} x1=".35" y1="0" x2=".65" y2="1">
          <stop stopColor={colors[0]} />
          <stop offset=".6" stopColor={colors[1]} />
          <stop offset="1" stopColor={colors[2]} />
        </linearGradient>
        <linearGradient id={paint + "-rim"} x2="0" y2="1">
          <stop stopColor="white" stopOpacity=".55" />
          <stop offset=".45" stopColor="white" stopOpacity=".08" />
          <stop offset="1" stopColor="#070e28" stopOpacity=".18" />
        </linearGradient>
      </defs>
      <path d={outline} fill="none" stroke="#0e1935" strokeOpacity=".16" strokeWidth="2" transform="translate(0 .65)" />
      <path d={outline} fill={"url(#" + paint + ")"} stroke={"url(#" + paint + "-rim)"} strokeWidth="1.4" />
      {children}
    </>
  )
}

function DatePage() {
  const now = useNow(30000)
  const timeZone = installation?.timeZone
  return (
    <Tile colors={["#fff", "#fff", "#ebeef6"]}>
      <path d="M3.2 21C3.5 7 8.2 3 22.5 3h19C55.8 3 60.5 7 60.8 21Z" fill="#f34c49" />
      <path d="M20 12h24" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <text x="32" y="51" textAnchor="middle" fontWeight="650" fontSize="31" letterSpacing="-1.6" fill="#242531">
        {now.toLocaleDateString(installation?.locale, { day: "numeric", timeZone })}
      </text>
    </Tile>
  )
}

function Illustration({ id, name }: { id: string; name: string }) {
  switch (id) {
    case "calendar":
      return <DatePage />
    case "console":
      return (
        <Tile colors={["#515868", "#252734", "#14141e"]}>
          <path
            d="m17 21 11 11-11 11"
            stroke="white"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path d="M33 43h14" stroke="#abbcff" strokeWidth="5" strokeLinecap="round" />
        </Tile>
      )
    case "journal":
    case "notes":
      return (
        <Tile colors={["#ffbf5c", "#ff7d25", "#e9461a"]}>
          <g transform="rotate(42 32 32)">
            <path d="M22 15q0-3 3-3h14q3 0 3 3v4H22Z" fill="#fff" opacity=".65" />
            <path d="M22 22h20l2 13-11 17V37a4 4 0 1 0-2 0v15L20 35Z" />
          </g>
        </Tile>
      )
    case "ui":
      return (
        <Tile colors={["#ac9cff", "#7752f7", "#5332cd"]}>
          {[.45, .72, 1].map((opacity, i) => (
            <path
              key={i}
              opacity={opacity}
              transform={"translate(0 " + (2 - i) * 9 + ")"}
              d="M30 13.5q2-1 4 0l16 8q2.7 1.5 0 3l-16 8q-2 1-4 0l-16-8q-2.7-1.5 0-3Z"
            />
          ))}
        </Tile>
      )
    case "account":
    case "auth":
    case "contacts":
      return (
        <Tile colors={["#6fbeff", "#3979f7", "#214cc9"]}>
          <circle cx="32" cy="24" r="9.5" />
          <path d="M32 36c-9.8 0-16.8 5.7-17 12 3.7 2.2 9.4 3 17 3s13.3-.8 17-3c-.2-6.3-7.2-12-17-12Z" opacity=".87" />
        </Tile>
      )
    case "drive":
    case "files":
    case "folder":
      return (
        <Tile colors={["#7ad4ff", "#289cf8", "#1265db"]}>
          <path d="M12 21q0-4 4-4h9q2 0 4 2l3 3h16q4 0 4 4v15H12Z" opacity=".58" />
          <path d="M12 29h40v14q0 5-5 5H17q-5 0-5-5Z" />
        </Tile>
      )
    case "launcher":
      return (
        <Tile colors={["#56596d", "#303344", "#171923"]}>
          <rect x="15" y="16" width="15" height="15" rx="4.5" />
          <rect x="35" y="15" width="15" height="15" rx="4.5" transform="rotate(15 42.5 22.5)" fill="#b0baff" />
          <rect x="15" y="35" width="15" height="15" rx="4.5" opacity=".92" />
          <rect x="34" y="35" width="15" height="15" rx="4.5" opacity=".78" />
        </Tile>
      )
    case "search":
      return (
        <Tile colors={["#fff", "#edf1f8", "#cbd0df"]}>
          <path d="m39 39 10 10" stroke="#454961" strokeWidth="6" strokeLinecap="round" />
          <circle cx="28" cy="28" r="13" stroke="#454961" strokeWidth="5" fill="#b9caff" fillOpacity=".46" />
        </Tile>
      )
    case "activity":
      return (
        <Tile colors={["#48d8be", "#00aa86", "#007659"]}>
          <path
            d="M11 35h10l6-16 9 26 6-16 3 6h8"
            fill="none"
            stroke="white"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Tile>
      )
    case "settings":
      return (
        <Tile colors={["#b7bece", "#7a8498", "#535a70"]}>
          <g stroke="#fff" strokeWidth="6.5">
            <circle cx="32" cy="32" r="12.5" fill="none" />
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} d="M32 18v-5" transform={"rotate(" + i * 45 + " 32 32)"} strokeLinecap="round" />
            ))}
          </g>
        </Tile>
      )
    case "tide":
      return (
        <Tile colors={["#3cb2ff", "#096fcc", "#0050a5"]}>
          <g transform="scale(2.66667)">
            <path
              d="M12 3.25S5.5 9.6 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 9.6 12 3.25 12 3.25Z"
              stroke="#fff"
              strokeWidth="1.75"
              fill="none"
              strokeLinejoin="round"
            />
            <path
              d="M7.75 14.75c1.42-1.4 2.83-1.4 4.25 0s2.83 1.4 4.25 0a4.25 4.25 0 0 1-8.5 0Z"
              opacity=".55"
            />
          </g>
        </Tile>
      )
    default: {
      const colors = [
        ["#b594ff", "#745de4", "#5335ad"],
        ["#66c1f7", "#2575cb", "#294cb4"],
        ["#fc82a5", "#d84167", "#aa2c5c"],
        ["#59cabd", "#0e9992", "#066974"]
      ] as const
      return (
        <Tile colors={colors[id.charCodeAt(0) % colors.length] ?? colors[0]}>
          <text x="32" y="44" textAnchor="middle" fontSize="34" fontWeight="650">
            {Array.from(name.trim())[0]?.toUpperCase()}
          </text>
        </Tile>
      )
    }
  }
}
/** @internal */
export function DesktopIcon({ id, name, src }: { id: string; name: string; src?: string | undefined }) {
  const [failed, setFailed] = useState("")
  if (src && failed !== src) {
    return (
      <img
        draggable={false}
        alt=""
        src={brandImageAt(src, 180)}
        referrerPolicy="no-referrer"
        className="size-full object-contain"
        onError={() => setFailed(src)}
      />
    )
  }
  return (
    <svg className="size-full" fill="white" viewBox="0 0 64 64" aria-hidden="true">
      <Illustration id={id} name={name} />
    </svg>
  )
}
