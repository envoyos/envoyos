/**
 * Scalable, self-contained artwork for Home shortcuts.
 * @stability unstable
 * @since 0.0.1
 */
import { useId, useState } from "react"

interface Props {
  readonly id: string
  readonly name: string
  readonly style: "color" | "dark" | "light"
  readonly src?: string | undefined
}

const shell = "M50 1C73 1 83 1 91 9S99 27 99 50 99 83 91 91 73 99 50 99 17 99 9 91 1 73 1 50 1 17 9 9 27 1 50 1Z"

const palette = new Map([
  ["journal", ["#ffb340", "#db5213"]],
  ["auth", ["#a6c3e9", "#4266ac"]],
  ["ui", ["#6746ff", "#2b157f"]],
  ["launcher", ["#fbfcff", "#bac2cd"]],
  ["appearance", ["#ebedf1", "#888e99"]]
])

function Gear({ metal }: { metal: string }) {
  return (
    <>
      <circle cx="50" cy="50" r="42" fill="#272930" stroke="#ffffffaa" strokeWidth="2" />
      <circle cx="50" cy="50" r="37" fill="none" stroke="#83878f" strokeWidth="8" strokeDasharray="2.4 3.4" />
      <circle cx="50" cy="50" r="32" fill="#34353c" stroke="#151821" strokeWidth="2" />
      <g fill={metal} stroke="#595e6a" strokeWidth=".8">
        {Array.from({ length: 12 }, (_, tooth) => (
          <path key={tooth} transform={`rotate(${tooth * 30} 50 50)`} d="M44 25 46 16Q50 15 54 16L56 25Z" />
        ))}
        <circle cx="50" cy="50" r="26" />
        <circle cx="50" cy="50" r="19" fill="#272932" />
        <path d="M46 29h8v21l16 10-4 7-16-10-16 10-4-7 16-10Z" />
        <circle cx="50" cy="50" r="10" />
        <circle cx="50" cy="50" r="5" fill="#282831" />
      </g>
    </>
  )
}

function Artwork({ id, name, style, prefix }: Props & { prefix: string }) {
  const metal = `url(#${prefix}metal)`
  const gleam = `url(#${prefix}gleam)`

  switch (id) {
    case "console":
    case "activity":
      return (
        <>
          <path
            d={shell}
            transform="translate(5 5) scale(.9)"
            fill={`url(#${prefix}display)`}
            stroke="#12161c"
            strokeWidth="2"
          />
          {id === "console" ?
            (
              <g fill="none" stroke="#78ffb0" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m24 31 19 16-19 16" />
                <path d="M50 66h23" stroke="white" />
              </g>
            ) :
            (
              <>
                <path
                  d="M20 24H80M14 37H86M14 50H86M14 63H86M20 76H80M24 20V80M37 14V86M50 14V86M63 14V86M76 20V80"
                  fill="none"
                  stroke="#45545c"
                />
                <path
                  d="M10 56H25L32 43L40 62L49 23L58 77L66 47L72 56H90"
                  stroke="#50fa90"
                  strokeWidth="5"
                  fill="none"
                  strokeLinejoin="round"
                />
              </>
            )}
        </>
      )
    case "appearance":
      return <Gear metal={metal} />
    case "ui":
      return (
        <>
          {["#7761ff", "#28cdff", "#ff507c"].map((color, index) => (
            <g key={color} fill={color} transform={`translate(0 ${16 - index * 16})`}>
              <path
                id={prefix + index}
                d="M43 28Q50 24 57 28L86 44Q94 50 86 56L57 72Q50 76 43 72L14 56Q6 50 14 44Z"
                stroke="#ffffffac"
                strokeWidth="1.5"
              />
              <use href={"#" + prefix + index} fill={gleam} />
            </g>
          ))}
        </>
      )
    case "launcher":
      return (
        <>
          {["#ff584f", "#24abff", "#ffbb11", "#37d879", "#9682ff", "#ff4e92", "#50c9fa", "#ff8629", "#2bb6a5"].map((
            color,
            index
          ) => (
            <g key={color} transform={`translate(${14 + index % 3 * 26} ${14 + Math.floor(index / 3) * 26})`}>
              <rect y="1.5" width="20" height="20" rx="6" fill="#0003" />
              <rect width="20" height="20" rx="6" fill={color} />
              <rect width="20" height="20" rx="6" fill={gleam} stroke="#fff6" />
            </g>
          ))}
        </>
      )
    case "auth":
      return (
        <g fill={metal} stroke="#424b6070" strokeWidth="1.6">
          <circle cx="50" cy="32" r="18" />
          <path d="M17 78C17 47 83 47 83 78 83 90 17 90 17 78Z" />
        </g>
      )
    case "journal":
      return (
        <>
          <path d="M21 3V95" stroke="#73310a66" strokeWidth="5" />
          <path d="M24 2V94" stroke="#ffdea059" strokeWidth="2" />
          <path d="M31 4V91M89 12V87" stroke="#fff2c4" strokeWidth="1.7" strokeDasharray="3 3" opacity=".65" />
          <rect x="38" y="24" width="44" height="32" rx="5" fill="#68270070" />
          <rect x="38" y="22" width="44" height="32" rx="5" fill="#fff8db" />
          <path d="M45 34H75M45 42H66" stroke="#9f724d" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M19 90Q19 84 25 84H94L89 91H20Z" fill="#fff1cf" />
          <path d="M62 84H74V98L68 93 62 98Z" fill="#ed3933" />
        </>
      )
    default:
      return (
        <text
          x="50"
          y="70"
          textAnchor="middle"
          fontWeight="650"
          fontSize="58"
          fill={style === "light" ? "#26374b" : "white"}
        >
          {Array.from(name.trim() || id)[0]?.toLocaleUpperCase()}
        </text>
      )
  }
}

/**
 * Installation artwork takes precedence over the system icon and falls back on load failure.
 * The containing shortcut supplies the accessible name.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DesktopIcon({ id, name, style, src }: Props) {
  const prefix = useId()
  const [failed, setFailed] = useState<string>()

  if (src && src !== failed) {
    return (
      <img
        alt=""
        draggable={false}
        referrerPolicy="no-referrer"
        className="size-full rounded-[23%] object-contain"
        src={src}
        onError={() => setFailed(src)}
      />
    )
  }

  const hue = Array.from(id).reduce((value, letter) => (value * 31 + letter.charCodeAt(0)) % 360, 0)
  const colors = style === "dark" ?
    ["#494c54", "#101014"] :
    style === "light" ?
    ["#ffffff", "#ced5df"] :
    palette.get(id) ?? [`hsl(${hue} 80% 65%)`, `hsl(${hue + 28} 80% 35%)`]
  const bezel = style === "color" && (id === "console" || id === "activity")

  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full">
      <defs>
        <linearGradient id={prefix + "body"} x2="0" y2="1">
          <stop stopColor={colors[0]} />
          <stop offset="1" stopColor={colors[1]} />
        </linearGradient>
        <linearGradient id={prefix + "metal"} x1=".2" x2=".5" y2="1">
          <stop stopColor="white" />
          <stop offset=".45" stopColor="#dfe6ef" />
          <stop offset=".75" stopColor="#aab1bd" />
          <stop offset="1" stopColor="#eef1f7" />
        </linearGradient>
        <linearGradient id={prefix + "display"} x2=".4" y2="1">
          <stop stopColor="#333c48" />
          <stop offset="1" stopColor="#080a0f" />
        </linearGradient>
        <linearGradient id={prefix + "gleam"} x2="0" y2="1">
          <stop stopColor="white" stopOpacity=".42" />
          <stop offset=".42" stopColor="white" stopOpacity="0" />
          <stop offset=".83" stopOpacity="0" />
          <stop offset="1" stopOpacity=".17" />
        </linearGradient>
      </defs>
      <path d={shell} fill={`url(#${prefix}${bezel ? "metal" : "body"})`} />
      <Artwork id={id} name={name} style={style} prefix={prefix} />
      <path d={shell} fill={`url(#${prefix}gleam)`} stroke="#ffffff69" strokeWidth="1.5" />
    </svg>
  )
}
