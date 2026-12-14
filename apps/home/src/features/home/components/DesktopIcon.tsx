/**
 * Home shortcut artwork draws each layer at the current icon size.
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
  ["journal", ["#fff", "#f2f2f1"]],
  ["auth", ["#c0bcb1", "#918c7e"]],
  ["ui", ["#51c9ff", "#0059e5"]],
  ["launcher", ["#fff", "#ebeaee"]],
  ["appearance", ["#dedee2", "#85878e"]],
  ["activity", ["#343b46", "#090b0f"]],
  ["console", ["#2a2c32", "#08090c"]]
])

function Gear({ metal }: { metal: string }) {
  return (
    <>
      <circle cx="50" cy="50" r="43" fill="#393a40" stroke={metal} strokeWidth="2" />
      <circle cx="50" cy="50" r="38.5" fill="none" stroke="#a7a8ae" strokeWidth="8" strokeDasharray="1.9 2.58" />
      <circle cx="50" cy="50" r="34" fill="#444550" stroke="#12141c" strokeWidth="2" />
      <g fill={metal} stroke="#2c2d35" strokeWidth=".8">
        {Array.from({ length: 15 }, (_, tooth) => (
          <path key={tooth} transform={`rotate(${tooth * 24} 50 50)`} d="M44 26 46 17Q50 16 54 17L56 26Z" />
        ))}
        <circle cx="50" cy="50" r="26" />
        <circle cx="50" cy="50" r="19" fill="#34363c" />
        <path d="M46 29h8v21l16 10-4 7-16-10-16 10-4-7 16-10Z" />
        <circle cx="50" cy="50" r="11" />
        <circle cx="50" cy="50" r="5" fill="#4a4b53" />
      </g>
    </>
  )
}

function Artwork({ id, name, style, prefix }: Props & { prefix: string }) {
  const metal = `url(#${prefix}metal)`
  const gleam = `url(#${prefix}gleam)`
  const ink = style === "dark" ? "#fff" : "#30333b"

  switch (id) {
    case "console":
    case "activity":
      return (
        <>
          <path
            d={shell}
            transform="translate(4 4) scale(.92)"
            fill={`url(#${prefix}display)`}
            stroke="#13151b"
            strokeWidth="2"
          />
          {id === "console" ?
            (
              <g fill="none" stroke="#f6f7fa" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
                <path d="m21 28 22 18-22 18" />
                <path d="M50 67h25" />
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
          <path d="M18 36H82M18 64H82M36 18V82M64 18V82M22 22L78 78M22 78L78 22" stroke="#ffffff69" fill="none" />
          <circle cx="50" cy="50" r="32" fill="none" stroke="#ffffff99" strokeWidth="1.5" />
          {["#6b41fa", "#2ed9ed", "#fff"].map((color, index) => (
            <g key={color} transform={`translate(0 ${17 - index * 17})`}>
              <path
                d="M43 30Q50 26 57 30L86 46Q92 50 86 54L57 70Q50 74 43 70L14 54Q8 50 14 46Z"
                fill={color}
                stroke="#fff9"
                strokeWidth="1.5"
              />
              <path d="M20 50L50 34 80 50 50 66Z" fill={gleam} />
            </g>
          ))}
        </>
      )
    case "launcher":
      return (
        <>
          <rect x="15" y="19" width="70" height="16" rx="8" fill="#9196a170" />
          <circle cx="24" cy="26" r="4" stroke="white" strokeWidth="2.4" fill="none" />
          <path d="m27 29 3 3" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
          {["#19b8f9", "#4bd268", "#fa4d6c", "#ffab27", "#a774ed", "#959ca4"].map((fill, index) => (
            <g key={fill} transform={`translate(${16 + index % 3 * 25} ${43 + Math.floor(index / 3) * 21})`}>
              <rect y="1" width="18" height="16" rx="5" fill="#151d3940" />
              <rect width="18" height="16" rx="5" fill={fill} />
              <rect width="18" height="16" rx="5" fill={gleam} />
            </g>
          ))}
        </>
      )
    case "auth":
      return (
        <>
          {["#04b4ff", "#ffc32d", "#ff5236", "#34cf5a"].map((fill, index) => (
            <rect key={fill} x="84" y={index * 25} width="16" height="26" fill={fill} />
          ))}
          <path d="M86 0V100" stroke="#25273a44" strokeWidth="3" />
          <circle cx="44" cy="50" r="32" fill="#24232635" stroke="#fff9" strokeWidth="1.5" />
          <circle cx="44" cy="41" r="13.5" fill="white" />
          <path d="M21 71C23 53 65 53 67 71Q44 93 21 71" fill="white" />
        </>
      )
    case "journal":
      return (
        <>
          <path d="M0 0H100V27H0Z" fill="#ffc215" />
          <path d="M0 27H100" stroke="#c7890a" strokeWidth="1.5" />
          <path d="M4 33H96" stroke={ink} strokeDasharray="1.7 2" strokeWidth="2" opacity=".3" />
          <path d="M0 48H100M0 65H100M0 82H100" stroke={ink} opacity=".25" strokeWidth="1.6" />
        </>
      )
    default:
      return (
        <text x="50" y="70" textAnchor="middle" fontWeight="650" fontSize="58" fill={style === "light" ? ink : "white"}>
          {Array.from(name.trim() || id)[0]?.toLocaleUpperCase()}
        </text>
      )
  }
}

/**
 * User artwork takes priority. When it fails, render a bundled icon or an initial.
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
        <clipPath id={prefix + "mask"}>
          <path d={shell} />
        </clipPath>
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
          <stop stopColor="#252a35" />
          <stop offset="1" stopColor="#08090c" />
        </linearGradient>
        <linearGradient id={prefix + "gleam"} x2="0" y2="1">
          <stop stopColor="white" stopOpacity=".42" />
          <stop offset=".42" stopColor="white" stopOpacity="0" />
          <stop offset=".83" stopOpacity="0" />
          <stop offset="1" stopOpacity=".12" />
        </linearGradient>
      </defs>
      <path d={shell} fill={`url(#${prefix}${bezel ? "metal" : "body"})`} />
      <g clipPath={`url(#${prefix}mask)`}>
        <Artwork id={id} name={name} style={style} prefix={prefix} />
      </g>
      <path d={shell} fill={`url(#${prefix}gleam)`} stroke="#ffffff69" strokeWidth="1.5" />
    </svg>
  )
}
