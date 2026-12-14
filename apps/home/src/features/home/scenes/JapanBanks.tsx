/**
 * Raked garden, stone lantern and pivoting bamboo fountain.
 * @stability unstable
 * @since 0.0.1
 */
import { Motion } from "./Motion.tsx"

function Sand() {
  return (
    <>
      <defs>
        <linearGradient id="japan-sand" x1=".15" y1="0" x2=".7" y2=".77">
          <stop stopColor="#b19e73" />
          <stop offset=".58" stopColor="#fff2c5" />
          <stop offset="1" stopColor="#d9c9a0" />
        </linearGradient>
        <clipPath id="japan-shore">
          <path d="M0 353L348 367Q658 419 561 492T218 740H0Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#japan-shore)">
        <rect width="600" y="336" height="451" fill="url(#japan-sand)" />
        {Array.from({ length: 25 }, (_, i) => (
          <ellipse
            key={i}
            cx="251"
            cy="533"
            rx={108 + i * 16}
            ry={42 + i * 9}
            fill="none"
            stroke="#ac9668"
            strokeWidth="3"
            opacity=".56"
          />
        ))}
        {Array.from({ length: 25 }, (_, i) => (
          <ellipse
            key={i}
            cx="251"
            cy="536"
            rx={108 + i * 16}
            ry={42 + i * 9}
            fill="none"
            stroke="#fff8df"
            strokeWidth="2"
            opacity=".78"
          />
        ))}
      </g>
      <use href="#japan-rock" transform="translate(229 541) scale(.81 1.5)" />
      <use href="#japan-rock" transform="translate(292 557) scale(.69 .52)" />
      <use href="#japan-grass" transform="translate(164 553) scale(.7)" />
    </>
  )
}

function Lantern() {
  return (
    <g transform="translate(1196 478)">
      <path fill="url(#japan-slate)" d="M-58 0L-50-25H-29V-98H32V-25H51L60 0Z" />
      <path fill="#354d45" d="M-15-99H31V-25H14L10-67H-12ZM-52-25H48L21-18H-46Z" />
      <path fill="#9caa8a" d="M-84-129H84L70-99 33-90H-33L-68-100Z" />
      <path fill="#30433f" d="M-82-127H84L68-100 24-92H-26L-48-108H26L38-120H-80Z" />
      <path fill="#778478" d="M-60-126V-204H61V-126Z" />
      <path fill="#344c49" d="M-38-204H60V-132L33-126H-38Z" />
      <rect x="-27" y="-191" width="52" height="56" rx="3" fill="#ffe988" />
      <path stroke="#77412a" strokeWidth="4" d="M0-198v69m-29-34h59" />
      <path d="M-48-188v45m94-45v44" stroke="#ffb737" strokeWidth="8" />
      <path fill="#213333" d="M-115-205q59-22 83-50h64q27 30 83 50l-14 11H-101Z" />
      <path
        fill="url(#japan-moss)"
        d="M-117-201q23-23 49-31 9-22 27-20l22-16 64 13q13 1 27 22l39 23-9 10-12-8-24 6-16-8-13 9-25-5-28 3-9 14-8-14-26 1-7 8-5-8Z"
      />
      <path fill="url(#japan-slate)" d="M-33-250l9-13h48l9 13Zm13-13q-18-14 0-24l20-23 20 23q18 10 0 24Z" />
      <circle cy="-160" r="94" fill="url(#japan-light)" opacity=".65" />
    </g>
  )
}

function Spout() {
  return (
    <g data-layer="Bamboo" transform="translate(1204 569)">
      <path d="M-104 14q-6 38-3 66" opacity="0" stroke="#caeace" strokeWidth="5" fill="none">
        <Motion
          layer="Bamboo"
          as="animate"
          attributeName="opacity"
          values="0;0;1;1;0;0"
          keyTimes="0;.515;.54;.64;.65;1"
          dur="10s"
          repeatCount="indefinite"
        />
      </path>
      <path d="M-108 18q-10 29-3 58" opacity="0" stroke="#e6f3d5" strokeDasharray="4 7" strokeWidth="2" fill="none">
        <Motion
          layer="Bamboo"
          as="animate"
          attributeName="opacity"
          values="0;0;1;1;0;0"
          keyTimes="0;.518;.54;.64;.65;1"
          dur="10s"
          repeatCount="indefinite"
        />
        <Motion
          layer="Bamboo"
          as="animate"
          attributeName="stroke-dashoffset"
          from="11"
          to="0"
          dur=".16s"
          repeatCount="indefinite"
        />
      </path>
      <path d="M0-10V48" stroke="#293f2a" strokeWidth="17" />
      <g>
        <Motion
          layer="Bamboo"
          as="animateTransform"
          attributeName="transform"
          type="rotate"
          values="14;14;-8;-8;14;14"
          keyTimes="0;.4;.53;.64;.73;1"
          dur="10s"
          repeatCount="indefinite"
        />
        <g transform="rotate(-90)">
          <path d="M-17-106H17V122H-17Z" fill="url(#japan-bamboo)" />
          <path d="M-18-63h36M-18 52h36" stroke="#415825" strokeWidth="6" />
          <ellipse cy="-106" rx="17" ry="7" fill="#1b4130" stroke="#d9d954" strokeWidth="3" />
        </g>
      </g>
      <path d="M-13 63V-8H9V63Z" fill="url(#japan-bamboo)" />
      <ellipse cx="-2" cy="-8" rx="11" ry="4" fill="#cfcb6a" />
      <circle r="5" fill="#293728" />
      <path d="M-16 9H13M-16 15H13" stroke="#694b26" strokeWidth="4" />
    </g>
  )
}

/** @internal */
export function Banks() {
  return (
    <>
      <path
        fill="#315930"
        d="M0 193L296 196 416 268 537 348 645 394 610 445 0 432ZM1600 179L1203 286 994 391 1043 544 1232 647 1600 706Z"
      />
      <path d="M0 169Q147 95 270 281L364 311V392H0Z" fill="#17442d" />
      <use href="#japan-crown" transform="translate(18 146) scale(1.76 1.95)" />
      <use href="#japan-crown" transform="translate(76 223) scale(1.3 1.65)" />
      <use href="#japan-crown" transform="translate(130 281) scale(1.82 1.5)" />
      <use href="#japan-crown" transform="translate(1220 201) scale(1 1.5)" />
      <use href="#japan-crown" transform="translate(1399 267) scale(1.46 1.26)" />
      <use href="#japan-pine" transform="translate(345 355) scale(.98 .85)" />
      <use href="#japan-pine" transform="translate(1484 368) scale(-.94 .86)" />
      <Sand />
      {[
        [42, 413, 1.4, 1.75],
        [222, 397, 1, 1.1],
        [338, 401, .84, .74],
        [465, 410, .97, .8],
        [540, 429, .71, .61],
        [615, 452, .57, .81],
        [528, 488, .42, .52],
        [497, 530, .38, .6],
        [422, 566, .55, .41],
        [363, 601, .67, .63],
        [297, 659, .83, .92],
        [196, 721, 1.03, .85],
        [69, 759, .98, 1.34],
        [1056, 404, .83, .72],
        [1168, 375, .71, .75],
        [1253, 415, .88, .74],
        [1376, 457, 1.15, 1.96],
        [1484, 488, 1.17, 1.03],
        [1577, 485, 1.17, 2.43],
        [1023, 440, .62, .83],
        [1025, 490, .7, .54],
        [1112, 539, 1.14, .92],
        [1267, 565, 1.34, 1.45],
        [1455, 573, 1.46, 1.39],
        [1590, 669, 1.75, 1.87],
        [1320, 655, 1.71, 1.13],
        [1184, 624, .85, .62]
      ].map(([x, y, w, h], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <use href="#japan-rock" transform={`scale(${i % 3 ? w : -w} ${h})`} />
          {i % 2 === 0 && <use href="#japan-grass" transform="translate(52 -7) scale(.94)" />}
        </g>
      ))}
      <Lantern />
      <Spout />
      {[
        [0, 880, 2, 2.67],
        [233, 936, 1.05, 1.56],
        [452, 979, 1.6, 1.5],
        [684, 942, 1.33, .8],
        [1066, 974, 1.28, 1.2],
        [1248, 960, 1.02, 1.7],
        [1456, 942, 1.7, 2.65],
        [1582, 836, 1.74, 2.71]
      ].map(([x, y, w, h], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${w} ${h})`}>
          <use href="#japan-rock" />
          <use href="#japan-grass" transform="translate(-30 -65)" />
        </g>
      ))}
    </>
  )
}
