/**
 * Application artwork for Home shortcuts and the taskbar.
 * @stability unstable
 * @since 0.0.1
 */
import { installation } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { useId, useState } from "react"

function DatePage() {
  const now = useNow(30000)
  const timeZone = installation?.timeZone
  return (
    <>
      <rect x="6" y="8" width="52" height="52" rx="10" fill="#c5ccd9" />
      <rect x="6" y="6" width="52" height="51" rx="10" fill="#fff" />
      <path d="M6 23v-7Q6 6 16 6h32q10 0 10 10v7Z" fill="#ee5148" />
      <path d="M18 5v7M46 5v7" stroke="#78342c" strokeWidth="6" strokeLinecap="round" />
      <path d="M18 4v7M46 4v7" stroke="#e7eaf0" strokeWidth="4" strokeLinecap="round" />
      <text x="32" y="50" textAnchor="middle" fontWeight="650" fontSize="29" fill="#252738">
        {now.toLocaleDateString(installation?.locale, { day: "numeric", timeZone })}
      </text>
    </>
  )
}

function Illustration({ id, name }: { id: string; name: string }) {
  const paint = useId()
  const fill = "url(#" + paint + ")"
  switch (id) {
    case "calendar":
      return <DatePage />
    case "console":
      return (
        <>
          <linearGradient id={paint} x2="0" y2="1">
            <stop stopColor="#f8fafc" />
            <stop offset=".8" stopColor="#c0c6cc" />
            <stop offset="1" stopColor="#939daa" />
          </linearGradient>
          <path d="M17 59q-1-3 6-4l2-10h14l2 10q7 1 6 4Z" fill="#969fad" />
          <rect x="16" y="55" width="32" height="4" rx="2" fill={fill} />
          <rect x="2" y="6" width="60" height="44" rx="8" fill="#6a7280" />
          <rect x="2" y="4" width="60" height="44" rx="8" fill={fill} />
          <rect x="5" y="7" width="54" height="36" rx="5" fill="#1d2330" />
          <path d="M5 12q0-5 5-5h34L8 43q-3-1-3-5Z" fill="#ffffff" opacity=".06" />
          <path
            d="m15 17 9 8-9 8"
            stroke="#77f9bd"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="4"
            fill="none"
          />
          <path d="M30 33h12" stroke="#fafafa" strokeWidth="4" strokeLinecap="round" />
          <circle cx="53" cy="45.5" r="1.15" fill="#288d5c" />
        </>
      )
    case "journal":
    case "notes":
      return (
        <>
          <linearGradient id={paint} x2="1" y2=".6">
            <stop stopColor="#ffca55" />
            <stop offset=".3" stopColor="#ffda70" />
            <stop offset="1" stopColor="#efa428" />
          </linearGradient>
          <rect x="8" y="6" width="48" height="54" rx="6" fill="#ae6014" />
          <rect x="12" y="43" width="42" height="15" rx="4" fill="#fff8e4" />
          <path d="M14 55h40" stroke="#ddd0af" strokeWidth="1.5" />
          <path d="M38 49h9v14l-4.5-3-4.5 3Z" fill="#d83742" />
          <path d="M8 54V10a7 7 0 0 1 7-7h36q5 0 5 5v39q0 5-5 5H15q-5 0-7 4Z" fill={fill} />
          <path d="M15 4v47" stroke="#c36c0d" opacity=".5" strokeWidth="3" />
          <path d="M18 4v47" stroke="#fff" opacity=".45" />
          <rect x="23" y="14" width="26" height="15" rx="2" fill="#fffaf0" />
          <path d="M27 19h18M27 24h12" stroke="#bda879" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )
    case "ui":
      return (
        <>
          {["#8240ef", "#4385ff", "#2ed3c3"].map((color, index) => (
            <g key={color} transform={"translate(0 " + (2 - index) * 12 + ")"}>
              <path d="M3 16h58v5q0 2-3 4L35 38q-3 2-6 0L6 25q-3-2-3-4Z" fill={color} />
              <path d="M3 16h58v5q0 2-3 4L35 38q-3 2-6 0L6 25q-3-2-3-4Z" opacity=".23" />
              <path d="M29 2q3-1.6 6 0l23 12q6 3 0 6L35 33q-3 2-6 0L6 20q-6-3 0-6Z" fill={color} />
            </g>
          ))}
          <path d="m16 17 16-8 16 8-16 9Z" fill="#e6fffc" />
          <path d="m26 17 6-3 6 3-6 3Z" fill="#0d9789" />
        </>
      )
    case "account":
    case "auth":
    case "contacts":
      return (
        <>
          <linearGradient id={paint} x2=".8" y2="1">
            <stop stopColor="#def1ff" />
            <stop offset="1" stopColor="#9ec0ff" />
          </linearGradient>
          <rect x="6" y="8" width="52" height="51" rx="9" fill="#49669a" />
          <rect x="47" y="9" width="14" height="14" rx="3" fill="#ff7762" />
          <rect x="47" y="26" width="14" height="14" rx="3" fill="#ffc853" />
          <rect x="47" y="43" width="14" height="13" rx="3" fill="#2dce9c" />
          <rect x="6" y="5" width="49" height="53" rx="8" fill={fill} />
          <path d="M6 18h6M6 31h6M6 44h6" stroke="#485478" strokeWidth="4" strokeLinecap="round" />
          <circle cx="33" cy="25" r="9" fill="#4559b8" />
          <path d="M18 46q0-10 15-10t15 10q0 3-15 3t-15-3Z" fill="#4559b8" />
        </>
      )
    case "drive":
    case "files":
    case "folder":
      return (
        <>
          <linearGradient id={paint} x2=".2" y2="1">
            <stop stopColor="#7cd3ff" />
            <stop offset="1" stopColor="#3286f2" />
          </linearGradient>
          <path d="M3 14q0-6 6-6h12q4 0 6 3l4 4h23q6 0 6 6v30q0 5-6 5H9q-6 0-6-6Z" fill="#1767c8" />
          <rect x="8" y="19" width="48" height="30" rx="3" fill="#e2f1ff" />
          <path d="M2 30q-.5-5 5-5h19l5-4h26q5 0 5 5l-2 25q0 5-6 5H10q-6 0-6-5Z" fill={fill} stroke="#93d3ff" />
        </>
      )
    case "launcher":
      return (
        <>
          {["#549afa", "#ffac37", "#fb6474", "#26c595", "#9f74ff", "#4bbffa", "#ff8450", "#65b053", "#4382ed"].map((
            color,
            i
          ) => (
            <rect
              key={color}
              x={5 + i % 3 * 19}
              y={5 + Math.floor(i / 3) * 19}
              width="16"
              height="16"
              rx="5"
              fill={color}
            />
          ))}
        </>
      )
    case "activity":
      return (
        <>
          <rect x="3" y="5" width="58" height="54" rx="12" fill="#414a64" />
          <rect x="6" y="8" width="52" height="48" rx="9" fill="#182134" />
          <path d="M8 20h48M8 32h48M8 44h48M20 9v46M32 9v46M44 9v46" stroke="#31415b" />
          <path
            d="M8 36h10l6-14 7 23 8-28 5 19h12"
            stroke="#54e1bc"
            strokeWidth="3.5"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      )
    case "settings":
      return (
        <>
          <linearGradient id={paint} x2=".1" y2="1">
            <stop stopColor="#b6bfce" />
            <stop offset="1" stopColor="#737d93" />
          </linearGradient>
          <circle cx="32" cy="32" r="23" fill={fill} />
          {Array.from({ length: 10 }, (_, i) => (
            <rect
              key={i}
              x="27"
              y="3"
              width="10"
              height="15"
              rx="2"
              fill={fill}
              transform={"rotate(" + i * 36 + " 32 32)"}
            />
          ))}
          <circle cx="32" cy="32" r="17" stroke="#dbe3eb" strokeWidth="2" fill="#424f65" />
          <circle cx="32" cy="32" r="10" stroke="#263245" strokeWidth="2" fill={fill} />
        </>
      )
    case "tide":
      return (
        <g transform="scale(2.66667)">
          <rect x="1" y="1" width="22" height="22" fill="#096fcc" rx="5" />
          <path
            d="M12 3.25S5.5 9.6 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 9.6 12 3.25 12 3.25Z"
            stroke="#fff"
            strokeWidth="1.75"
            fill="none"
            strokeLinejoin="round"
          />
          <path
            d="M7.75 14.75c1.42-1.4 2.83-1.4 4.25 0s2.83 1.4 4.25 0a4.25 4.25 0 0 1-8.5 0Z"
            fill="#fff"
            opacity=".55"
          />
        </g>
      )
    default:
      return (
        <>
          <rect
            x="4"
            y="4"
            width="56"
            height="56"
            rx="14"
            fill={["#6050c5", "#2774bc", "#ad4264", "#087d70"][id.charCodeAt(0) % 4]}
          />
          <text x="32" y="44" textAnchor="middle" fontSize="35" fontWeight="650" fill="#fff">
            {Array.from(name.trim())[0]?.toUpperCase()}
          </text>
        </>
      )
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
        src={src}
        referrerPolicy="no-referrer"
        className="size-full object-contain"
        onError={() => setFailed(src)}
      />
    )
  }
  return (
    <svg className="size-full" viewBox="0 0 64 64" aria-hidden="true">
      <Illustration id={id} name={name} />
    </svg>
  )
}
