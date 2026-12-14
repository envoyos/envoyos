/**
 * A hillside garden in the late afternoon.
 * @stability unstable
 * @since 0.0.1
 */
import { Banks } from "./JapanBanks.tsx"
import { GardenPrints, Maple } from "./JapanGarden.tsx"
import { Pond } from "./JapanPond.tsx"
import { Motion } from "./Motion.tsx"

function Grove() {
  return (
    <>
      <defs>
        <radialGradient id="japan-day" cx=".46" cy=".33">
          <stop stopColor="#fff9b6" />
          <stop offset=".38" stopColor="#cee575" />
          <stop offset=".61" stopColor="#89b255" />
          <stop offset="1" stopColor="#145245" />
        </radialGradient>
        <linearGradient id="japan-bamboo">
          <stop stopColor="#173c25" />
          <stop offset=".28" stopColor="#5b8b3b" />
          <stop offset=".68" stopColor="#95b144" />
          <stop offset=".95" stopColor="#255833" />
        </linearGradient>
        <g id="japan-stem">
          <path fill="url(#japan-bamboo)" d="M-9-50H9V460H-9Z" />
          <path d="M-11 43h22M-11 169h22M-11 282h22M-11 391h22" stroke="#9eb56d" strokeWidth="5" />
          <path d="M-10 47h20M-10 173h20M-10 286h20M-10 395h20" stroke="#073932" strokeWidth="3" />
          <path
            d="M4 170q17-64 107-91-27 24-67 37 36-15 81-5-47 7-88 12l-15 18q22-10 54-2-31 6-59 6ZM-3 54q-39-40-111-49 44-6 80 17-42-37-39-61 48 57 70 93Z"
            fill="#1b572f"
          />
        </g>
      </defs>
      <rect width="1600" height="430" fill="url(#japan-day)" />
      {Array.from({ length: 65 }, (_, i) => {
        const x = i * 379 % 1600
        const light = Math.abs(x - 740) / 800
        return (
          <use
            key={i}
            href="#japan-stem"
            opacity={.05 + light * .83}
            transform={`translate(${x} ${-i * 11 % 133}) skewX(${i * 5 % 19 - 9}) scale(${.35 + i % 9 * .09} 1)`}
          />
        )
      })}
      {Array.from({ length: 24 }, (_, i) => (
        <use
          key={i}
          href="#japan-crown"
          opacity=".74"
          transform={`translate(${i * 79} ${162 + Math.cos(i * 76) * 35}) scale(1.17 1.42)`}
        />
      ))}
      <path fill="#1b5234" d="M0 130L739 176 878 150 1600 132V298H0Z" />
      {Array.from({ length: 13 }, (_, i) => (
        <use
          key={i}
          href="#japan-rock"
          transform={`translate(${350 + i * 74} ${233 + Math.sin(i * 73) * 29}) scale(.78 .86)`}
        />
      ))}
      <path d="M756 171Q757 239 728 290H834Q812 249 813 171Z" fill="#a0d4c7" />
      <g stroke="#fffde4" fill="none" data-layer="Waterfall">
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            strokeDasharray={`${4 + i % 6} 7`}
            strokeWidth={1 + i % 4}
            d={`M${756 + i * 3.64} 197q0 46 ${(i - 8) * 3} 93`}
          >
            <Motion
              layer="Waterfall"
              as="animate"
              attributeName="stroke-dashoffset"
              from={11 + i % 6}
              to="0"
              dur={.14 + i % 4 * .02 + "s"}
              repeatCount="indefinite"
            />
          </path>
        ))}
        <ellipse cx="781" cy="286" rx="61" ry="7" fill="#d6f9da" />
      </g>
      {[[603, 260, 1.1], [687, 277, .63], [861, 269, .72], [1000, 250, 1.22]].map(([x, y, s]) => (
        <use key={x} href="#japan-rock" transform={`translate(${x} ${y}) scale(${s})`} />
      ))}
    </>
  )
}

function Bridge() {
  return (
    <g transform="translate(810 354)">
      <path fill="#123834" opacity=".46" d="M-339-12Q0 129 339-12V26Q0 152-339 26Z" />
      <path fill="#431d1e" d="M-352-8Q0-183 352-8V31Q0-127-352 31Z" />
      <path d="M-352-9Q0-184 352-9" stroke="#ef6630" strokeWidth="12" fill="none" />
      <path d="M-355-3Q0-178 355-3" stroke="#722518" strokeWidth="6" strokeDasharray="9 8" fill="none" />
      <path d="M-352-16Q0-191 352-16" stroke="#ffb146" strokeWidth="3" fill="none" />
      {Array.from({ length: 39 }, (_, i) => (
        <path key={i} stroke="#922817" strokeWidth="6" d={`M${i * 18 - 342} ${(i - 19) ** 2 * .233 - 102}v-48`} />
      ))}
      {[-144, -120].map((y) => (
        <path key={y} d={`M-351 ${y + 87}q351-174 702 0`} fill="none" stroke="#ce411c" strokeWidth="8" />
      ))}
      {Array.from({ length: 11 }, (_, i) => (
        <g key={i} transform={`translate(${i * 70 - 350} ${(i - 5) ** 2 * 3.47 - 91})`}>
          <path d="M-7-67H7V8H-7Z" fill="#982819" />
          <path d="M-6-68H2V3H-6Z" fill="#ea5020" />
          <path d="M-9-57H9V-74L0-85-9-74ZM-9 1H9V10H-9Z" fill="#2c2428" />
          <path d="M-9-58H9M-9-66H9" stroke="#e69e45" strokeWidth="2" />
        </g>
      ))}
      <path d="M-356-70Q0-250 356-70" stroke="#a92f18" strokeWidth="13" fill="none" />
      <path d="M-356-76Q0-256 356-76" stroke="#ffad4e" strokeWidth="3" fill="none" />
    </g>
  )
}

/** @internal */
export function Japan() {
  return (
    <>
      <GardenPrints />
      <defs>
        <linearGradient id="japan-rays" x2="0" y2="1">
          <stop stopColor="#fff7aa" />
          <stop offset="1" stopColor="#fffbaf" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="japan-light">
          <stop stopColor="#fff2a7" />
          <stop offset="1" stopColor="#fff8a6" stopOpacity="0" />
        </radialGradient>
        <filter id="japan-ink" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".76" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <pattern id="japan-paper" patternUnits="userSpaceOnUse" width="200" height="200">
          <rect width="200" height="200" filter="url(#japan-ink)" />
        </pattern>
      </defs>
      <Grove />
      <Pond />
      <g data-layer="Waterfall">
        <path d="M747 279L730 332 747 337 799 335 831 330 820 279Z" fill="#badfc9" />
        <path
          d="M752 286l-13 43m21-42-9 45m24-41-6 48m20-54 4 51m6-52 13 51m-2-55 13 50"
          stroke="#f6ffdb"
          strokeWidth="6"
          strokeDasharray="7 4"
        >
          <Motion
            layer="Waterfall"
            as="animate"
            attributeName="stroke-dashoffset"
            from="11"
            to="0"
            dur=".2s"
            repeatCount="indefinite"
          />
        </path>
        <g fill="#e6ffe2">
          <ellipse cx="781" cy="333" rx="62" ry="6" />
          {Array.from({ length: 19 }, (_, i) => (
            <ellipse key={i} cx={729 + i * 6} cy={328 + i % 5} rx={4 + i % 7} ry={4 + i % 5}>
              <Motion
                layer="Waterfall"
                as="animate"
                attributeName="cy"
                values="326;332;326"
                dur={.66 + i % 4 * .15 + "s"}
                begin={-i * .39 + "s"}
                repeatCount="indefinite"
              />
            </ellipse>
          ))}
        </g>
      </g>
      <Bridge />
      <Banks />
      <g data-layer="Sunlight">
        <Motion
          layer="Sunlight"
          as="animate"
          attributeName="opacity"
          values=".6;.85;.6"
          dur="17s"
          repeatCount="indefinite"
        />
        <circle fill="url(#japan-light)" cx="730" cy="40" r="294" />
        <g fill="url(#japan-rays)" opacity=".22">
          <Motion
            layer="Sunlight"
            as="animateTransform"
            attributeName="transform"
            type="skewX"
            values="-1;2;-1"
            dur="19s"
            repeatCount="indefinite"
          />
          <path d="M703 0L188 620 350 604 726 0ZM757 0L448 687 557 677 780 0ZM843 0L812 594 903 582 854 0Z" />
          {Array.from({ length: 50 }, (_, i) => (
            <ellipse key={i} cx={178 + i * 217 % 1194} cy={150 + i * i * 77 % 620} rx={4 + i % 13} ry={2 + i % 6} />
          ))}
        </g>
      </g>
      <Maple />
      <rect width="1600" height="900" fill="url(#japan-paper)" opacity=".14" />
    </>
  )
}
