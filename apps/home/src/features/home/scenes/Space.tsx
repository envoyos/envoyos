/**
 * The orbit of a gas giant above a moon at sunrise.
 * @stability unstable
 * @since 0.0.1
 */
import { Motion } from "./Motion.tsx"

import { SpaceExplorer } from "./SpaceExplorer.tsx"
import { SpaceMeteors } from "./SpaceMeteors.tsx"
import { SpacePlanet } from "./SpacePlanet.tsx"
import { SpaceTerrain } from "./SpaceTerrain.tsx"

function Starfield() {
  let seed = 6182
  function phase() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  return (
    <>
      {["#dacaf3", "#ffe5de", "#badfff", "#eddaf7", "#ffb5a8", "#ffe6e1"].map((color, i) => {
        let stars = ""
        for (let n = 0; n < 310; n++) {
          const x = Math.floor(phase() * 1600)
          const y = Math.floor(phase() * 780)
          stars += "M" + x + " " + y + "h.01"
        }
        return (
          <path
            key={i}
            d={stars}
            stroke={color}
            strokeLinecap="round"
            strokeWidth={.6 + i * .22}
            opacity={.4 + i * .064}
          />
        )
      })}
      <g data-layer="Starlight">
        {[
          [318, 173],
          [104, 508],
          [460, 360],
          [371, 509],
          [150, 222],
          [631, 92],
          [1063, 78],
          [1210, 445],
          [1357, 328],
          [1488, 76],
          [1313, 181],
          [1140, 635],
          [783, 674]
        ].map(([x, y], i) => (
          <g key={i} transform={"translate(" + x + " " + y + ") scale(" + (.3 + (i * 713 % 11) * .08) + ")"}>
            <Motion
              layer="Starlight"
              as="animate"
              attributeName="opacity"
              values=".4;1;.5;.65;.4"
              dur={5 + i % 4 + "s"}
              begin={"-" + i * .72 + "s"}
              repeatCount="indefinite"
            />
            <circle r="28" fill="url(#space-star)" />
            <path d="M-10 0Q0-1 0-17Q1 0 10 0Q0 1 0 17Q-1 0-10 0" fill="#fffdfb" />
            <circle r="2" fill="#fff" />
          </g>
        ))}
      </g>
    </>
  )
}

/** @internal */
export function Space() {
  return (
    <>
      <defs>
        <linearGradient id="space-sky" x1=".6" y1="0" x2=".45" y2=".89">
          <stop stopColor="#080e2c" />
          <stop offset=".41" stopColor="#182356" />
          <stop offset=".63" stopColor="#514178" />
          <stop offset=".8" stopColor="#ba638d" />
          <stop offset="1" stopColor="#ff966a" />
        </linearGradient>
        <radialGradient id="space-moon" cx=".12" cy=".16" r=".86">
          <stop stopColor="#fffac4" />
          <stop offset=".22" stopColor="#ff9b63" />
          <stop offset=".52" stopColor="#743469" />
          <stop offset=".72" stopColor="#281c4f" />
          <stop offset=".82" stopColor="#131843" />
          <stop offset="1" stopColor="#3d3870" />
        </radialGradient>
        <radialGradient id="space-star">
          <stop stopColor="#fff" />
          <stop offset=".18" stopColor="#b0dfff" stopOpacity=".45" />
          <stop offset="1" stopColor="#459cf0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="space-sun">
          <stop stopColor="#ffffce" />
          <stop offset=".08" stopColor="#ffe7a1" />
          <stop offset=".25" stopColor="#ff9165" stopOpacity=".8" />
          <stop offset=".64" stopColor="#f15766" stopOpacity=".45" />
          <stop offset="1" stopColor="#ea1e65" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="space-halo">
          <stop stopColor="#60b7ff" stopOpacity=".9" />
          <stop offset=".45" stopColor="#4075f2" stopOpacity=".48" />
          <stop offset="1" stopColor="#544cff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#space-sky)" />
      <ellipse cx="1020" cy="350" rx="725" ry="511" fill="url(#space-halo)" />
      <ellipse cx="768" cy="220" rx="360" ry="298" fill="url(#space-sun)" opacity=".7" />
      <Starfield />
      <SpaceMeteors />
      <circle cx="472" cy="231" r="48" fill="url(#space-moon)" stroke="#de916b" strokeOpacity=".42" />
      <circle cx="404" cy="265" r="8" fill="url(#space-moon)" />
      <SpacePlanet />
      <circle cx="425" cy="699" r="526" fill="url(#space-sun)" />

      <SpaceExplorer />
      <SpaceTerrain />
    </>
  )
}
