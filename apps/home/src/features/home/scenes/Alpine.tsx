import { useEffect, useState } from "react"

import alpine from "../../../wallpapers/alpine-full.webp"
import preview from "../../../wallpapers/alpine.webp"
import { Sunset, Trout } from "./AlpineLight.tsx"
import { Motion } from "./Motion.tsx"

// Each silhouette is a complete animation cel. Hold the outstretched wings between beats.
const wings = [
  "M-15-8h6v2h4v2h3v2h4v-3h3v-2h4v-2h6v2h-5v2H7v2H5v2H3v3h-5v-2h-2v-2h-3v-2h-3v-2h-5Z",
  "M-16-4h8v1h5v2h5v-2h4v-2h9v2H8v2H5v2H2v2h-4V1h-3v-2h-5v-1h-6Z",
  "M-15 0h5v-2h7v1h6v-2h6v1h5v2H7v1H3v2h-5V1h-9v1h-4Z",
  "M-12 5V2h3v-3h7v1h5v-2h5v2h3v3h2v3h-2V4H8V2H4v1h-7V2h-4v2h-3v2Z",
  "M-9 8V3h2v-4h5v1h5v-1h4v3h2v6H7V5H5V3H2v1h-4V3h-3v3h-2v2Z"
]
const glide = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1].map((index) =>
  wings[index]
).join(";")

function Birds() {
  return (
    <g data-layer="Birds" transform="translate(620 135)" fill="#211735">
      {[[0, 0, 1], [64, 22, .88], [110, 44, .76]].map(([x, y, size], i) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path transform={`scale(${size})`} d={wings[0]}>
            <Motion
              layer="Birds"
              as="animate"
              attributeName="d"
              calcMode="discrete"
              values={glide}
              dur={2.53 + i * .12 + "s"}
              begin={-i * .31 + "s"}
              repeatCount="indefinite"
            />
          </path>
          <Motion
            layer="Birds"
            as="animateTransform"
            attributeName="transform"
            type="translate"
            values={`${x} ${y};${x - 7} ${y + 6};${x + 3} ${y - 4};${x} ${y}`}
            dur={4.7 + i * .62 + "s"}
            repeatCount="indefinite"
          />
        </g>
      ))}
      <Motion
        layer="Birds"
        as="animateMotion"
        path="M1190 59 C860 75 580 -67 240 -27 S-330 100 -770 -46"
        begin="-26s"
        dur="44s"
        repeatCount="indefinite"
      />
    </g>
  )
}

function Chimney() {
  return (
    <g data-layer="Smoke" transform="translate(1473 548)">
      {Array.from({ length: 19 }, (_, i) => (
        <g key={i}>
          <Motion
            layer="Smoke"
            as="animateMotion"
            calcMode="linear"
            keyTimes="0;.24;.64;1"
            keyPoints="0;.10;.52;1"
            path={i % 2
              ? "M0 1 Q-9 -15 6 -26 T27 -42 Q27 -52 53 -55 T93 -99"
              : "M2 1 Q6 -10 -2 -19 Q-5 -25 14 -31 T34 -52 Q34 -63 63 -69 T107 -88"}
            begin={-i * .4 + "s"}
            dur="7.6s"
            repeatCount="indefinite"
          />
          <g opacity="0">
            <Motion
              layer="Smoke"
              as="animate"
              attributeName="opacity"
              values=".5;.86;.68;.39;.18;0"
              keyTimes="0;.04;.2;.48;.7;1"
              begin={-i * .4 + "s"}
              dur="7.6s"
              repeatCount="indefinite"
            />
            <Motion
              layer="Smoke"
              as="animateTransform"
              attributeName="transform"
              type="scale"
              values=".32;.67;.92;1.13;1.45;1.8"
              begin={-i * .4 + "s"}
              dur="7.6s"
              repeatCount="indefinite"
            />
            <path fill={i % 3 ? "#ffc0a1" : "#ffceae"} d="M-9 3v-6h4v-4h7v2h5v4h3v5H5v3H-5V3Z" />
            <path fill="#d78fb7" d="M-4 4v-4h3v-3h5v-3h4v5h4v5H7v4H0V4Z" />
            <path fill="#ffdfb3" d="M-8-3h3v-3h5v2h-4v3h-4Z" />
            <path fill="#ffc3bf" d="M10-9h4v3h-4ZM-14 2h3v3h-3Z" />
          </g>
        </g>
      ))}
    </g>
  )
}

function Lake() {
  return (
    <g data-layer="Reflections">
      <defs>
        <linearGradient id="alpine-ripple" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#9db9ff" stopOpacity=".28" />
          <stop offset=".28" stopColor="#ffbd88" />
          <stop offset=".54" stopColor="#ffc9bd" stopOpacity=".7" />
          <stop offset=".86" stopColor="#fd89be" />
          <stop offset="1" stopColor="#627ce9" stopOpacity=".45" />
        </linearGradient>
      </defs>
      {Array.from({ length: 28 }, (_, i) => {
        const y = 653 + Math.round(i * 6.9)
        const start = i < 18 ? 290 : 494
        const end = i < 9 ? 1020 : 1450
        const width = 15 + i * .66
        const fragments = Array.from({ length: 12 }, (_, j) => {
          const x = start + (i * 251 + j * 117) % (end - start)
          const length = Math.round(width * (1 + .63 * Math.cos(j * 2.4 + i)))
          return `M${x} ${j % 3 * 2}h${length}v2h-${length}Z`
        }).join("")
        return (
          <g key={y} transform={`translate(0 ${y})`}>
            <path d={fragments} fill={i % 3 ? "url(#alpine-ripple)" : "#302f75"} opacity="0">
              <Motion
                layer="Reflections"
                as="animateTransform"
                attributeName="transform"
                type="translate"
                values="-12 -2;8 1;16 3;28 4"
                begin={-i * 1.73 + "s"}
                dur={4.3 + i % 6 * .45 + "s"}
                repeatCount="indefinite"
              />
              <Motion
                layer="Reflections"
                as="animate"
                attributeName="opacity"
                values="0;.52;.28;.4;0"
                begin={-i * 1.73 + "s"}
                dur={4.3 + i % 6 * .45 + "s"}
                repeatCount="indefinite"
              />
            </path>
          </g>
        )
      })}
      {Array.from({ length: 72 }, (_, i) => {
        const cabin = i >= 52
        const y = cabin ? 731 + (i * 29) % 71 : 640 + i * 4
        const x = cabin
          ? (i % 2 ? 1417 : 1480) + Math.round(Math.sin(i * 11) * 13)
          : 540 + Math.round(Math.sin(i * 43) * (40 + i * 2))
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path
              d={i % 2 ? "M-8 0h17v2H-8ZM14 0h5v2h-5Z" : "M-16 0h24v2h-24ZM-10 2h12v1h-12Z"}
              fill={i % 4 ? "#fff7ae" : "#ff9589"}
              opacity=".3"
            >
              <Motion
                layer="Reflections"
                as="animate"
                attributeName="opacity"
                values="0;.12;.83;.31;0;0"
                begin={-i * .73 + "s"}
                dur={2.6 + (i % 13) * .17 + "s"}
                repeatCount="indefinite"
              />
              <Motion
                layer="Reflections"
                as="animateTransform"
                attributeName="transform"
                type="translate"
                values="-6 0;4 0;9 0;-6 0"
                begin={-i * .73 + "s"}
                dur={2.6 + (i % 13) * .17 + "s"}
                repeatCount="indefinite"
              />
            </path>
          </g>
        )
      })}
      {[[788, 776], [961, 688], [1246, 843]].map(([x, y], i) => (
        <g transform={`translate(${x} ${y})`} key={x}>
          <path fill="#ffb28b" opacity="0" d="M-27 0h12v2h-12Zm43 0h12v2H16Zm-30 4h26v2h-26Zm3-7h20v1h-20Z">
            <Motion
              layer="Reflections"
              as="animate"
              attributeName="opacity"
              values="0;.7;0;0"
              keyTimes="0;.02;.18;1"
              begin={-i * 4 + "s"}
              dur="13s"
              repeatCount="indefinite"
            />
            <Motion
              layer="Reflections"
              as="animateTransform"
              attributeName="transform"
              type="scale"
              values=".15;1.7;1.7"
              keyTimes="0;.18;1"
              begin={-i * 4 + "s"}
              dur="13s"
              repeatCount="indefinite"
            />
          </path>
        </g>
      ))}
    </g>
  )
}

function Pines() {
  return (
    <g data-layer="Pines">
      {[[69, 285, 1], [189, 449, .65], [1585, 428, .67], [1346, 490, .4], [301, 710, .58]].map((
        [x, y, size],
        index
      ) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
          <g fill={index < 2 ? "#111730" : "#181b39"}>
            <Motion
              layer="Pines"
              as="animateTransform"
              attributeName="transform"
              type="rotate"
              values="0 0 120;1.6 0 120;1 0 120;2.1 0 120;-.6 0 120;0 0 120"
              dur={6 + index * .29 + "s"}
              begin={-index * 1.32 + "s"}
              repeatCount="indefinite"
            />
            <path d="M-2 59V-5H2v15h4v5H2v12h6v-2h3v7H4v6h-9v-5h-8v-4h5v-3h6v-9h-5v-4h5Z" />
            {Array.from({ length: 8 }, (_, i) => (
              <g key={i} transform={`translate(0 ${37 + i * 15}) scale(${.42 + i * .14} .87)`}>
                <path d="M-3 0h-8v3h-7v5h-6V6h-4v7h6v4h5v-4h12V9H4v5h5v-3h6v6h6v-4h7v-3h6V6h-8V3h-7V0H4v-4h-7Z">
                  <Motion
                    layer="Pines"
                    as="animateTransform"
                    attributeName="transform"
                    type="rotate"
                    values="-2;3;-4;1;-2"
                    dur={2.8 + i * .13 + "s"}
                    begin={-i * .19 + "s"}
                    repeatCount="indefinite"
                  />
                </path>
              </g>
            ))}
          </g>
        </g>
      ))}
    </g>
  )
}

/** @internal */
export function Alpine() {
  const [source, setSource] = useState(preview)

  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (connection?.saveData || matchMedia("(prefers-reduced-data: reduce)").matches) return

    let active = true
    const load = () => {
      const image = new Image()
      image.fetchPriority = "low"
      image.src = alpine
      void image.decode().then(() => {
        if (active) setSource(alpine)
      }, () => {
        if (active) setSource(preview)
      })
    }
    const idle = window.requestIdleCallback?.(load)
    const timer = idle === undefined ? window.setTimeout(load, 300) : undefined
    return () => {
      active = false
      if (idle !== undefined) window.cancelIdleCallback(idle)
      window.clearTimeout(timer)
    }
  }, [])

  return (
    <g transform={`scale(${1600 / 1672} ${900 / 941})`}>
      <image href={source} width="1672" height="941" />
      <g shapeRendering="crispEdges">
        <Sunset />
        <Birds />
        <Chimney />
        <Lake />
        <Trout />
        <Pines />
        <g data-layer="Hearth" fill="#ffb84e">
          <path d="M1409 621h10v20h-10Zm14 0h10v20h-10Zm49 1h9v19h-9Zm14 0h8v19h-8Z" opacity=".1">
            <Motion
              layer="Hearth"
              as="animate"
              attributeName="opacity"
              values=".05;.29;.17;.41;.12;.08;.24;.05"
              dur="4.3s"
              repeatCount="indefinite"
            />
          </path>
          <path d="M1410 741h18v2h-18Zm62 16h23v2h-23Zm-67 8h24v2h-24Z" opacity=".2">
            <Motion
              layer="Hearth"
              as="animate"
              attributeName="opacity"
              values=".6;.12;.37;.08;.43;.5;.31;.6"
              dur="4.3s"
              repeatCount="indefinite"
            />
          </path>
        </g>
      </g>
    </g>
  )
}
