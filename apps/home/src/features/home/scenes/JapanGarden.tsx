/**
 * Moss, stone, maple and cloud-pruned pine shapes shared by the two banks.
 * @stability unstable
 * @since 0.0.1
 */
import { Motion } from "./Motion.tsx"

/** @internal */
export function GardenPrints() {
  return (
    <defs>
      <linearGradient id="japan-slate" x2=".34" y2="1">
        <stop stopColor="#bdc7aa" />
        <stop offset=".37" stopColor="#7b9082" />
        <stop offset=".57" stopColor="#486462" />
        <stop offset="1" stopColor="#102c33" />
      </linearGradient>
      <linearGradient id="japan-moss" x1=".28" y1="0" x2=".56" y2="1">
        <stop stopColor="#ebed72" />
        <stop offset=".32" stopColor="#9bbc32" />
        <stop offset=".66" stopColor="#508b35" />
        <stop offset="1" stopColor="#194e38" />
      </linearGradient>
      <radialGradient id="japan-needles" cx=".57" cy="0" r=".92">
        <stop stopColor="#92bc48" />
        <stop offset=".5" stopColor="#357539" />
        <stop offset=".89" stopColor="#104838" />
        <stop offset="1" stopColor="#082f2a" />
      </radialGradient>
      <pattern id="japan-lichen" width="85" height="46" patternUnits="userSpaceOnUse">
        {[["#e2f469", .56], ["#264c26", .41], ["#f0f78a", .3]].map(([paint, opacity], i) => (
          <path
            key={paint}
            opacity={opacity}
            fill={String(paint)}
            d={Array.from({ length: 28 }, (_, j) => {
              const x = (j * 19 + i * 17) % 85
              const y = (j * j + 11 * j + i * 7) % 46
              return `M${x} ${y}l2 -2h${j % 4}l-1 2Z`
            }).join("")}
          />
        ))}
      </pattern>
      <g id="japan-rock">
        <ellipse cy="1" rx="105" ry="13" fill="#0c2b2c" opacity=".8" />
        <path fill="url(#japan-slate)" d="M-99 1l4-19 27-41 20-16 49-8 51 12 30 28 17 43-34 8-61-5-40 6Z" />
        <path fill="#c5cec0" opacity=".5" d="M-96-9l28-50 20-16 23 4-30 17-6 15-16 8Z" />
        <path
          fill="#163b40"
          opacity=".8"
          d="M11-71L2-43l12 4 19 35-21-28 5 23-21-14-23 4 23-12-13-9 16-9ZM39-65l26 9 17 13 17 43-30 4-22-38 3 27-14-27Z"
        />
        <path stroke="#9baea0" strokeWidth="2" d="M-53-8l15-30 19-7m62 24 9 13m-23-22 5 16m-90-3 10-21" fill="none" />
        <path
          id="japan-cushion"
          d="M-90-33q7-17 15-22 4-17 20-17 12-16 32-11 13-9 31-3 23-6 34 7 19-4 27 16 16 3 18 31-6-13-13-8l-2 14-6-9-5 16-3-20q-12 0-12-8-8 3-14-3-4 11-15 7L9-23 11-44Q0-35-6-44q-10 0-12 10l-6-10q-24-5-31 8l-5-6-6 17-2-9-12 13 3-13Z"
        />
        <use href="#japan-cushion" fill="url(#japan-moss)" />
        <use href="#japan-cushion" fill="url(#japan-lichen)" opacity=".7" />
      </g>
      <g id="japan-grass">
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            fill={["#295931", "#6c9a30", "#b9c441", "#285634"][i % 4]}
            d={`M0 0q${i * 4 - 22} ${-30 - i * 7 % 48} ${i * 9 - 47} ${-18 - i * 11 % 43}Q${i * 5 - 27} -44 -5 0`}
          />
        ))}
      </g>
      <g id="japan-crown">
        <path
          d="M-97 8Q-124-8-79-13Q-68-45-46-33Q-20-60 20-38Q55-47 69-20Q106-21 97 3Q110 19 79 18Q47 37 13 23Q-30 39-56 21Q-90 27-97 8Z"
          fill="url(#japan-needles)"
        />
        {[["#b0c84d", -35], ["#548b36", -22], ["#245b35", -7], ["#093329", 11]].map(([color, y], i) => (
          <path
            key={color}
            fill={String(color)}
            d={Array.from({ length: 71 }, (_, k) => {
              const x = (k * 47 % 193 - 96) * [.7, .92, 1, .96][i]
              return `M${x} ${Number(y) + k * 17 % 12 + 13 * (x / 94) ** 2}l-6 -3 5 1-5-6 7 4 2-9 1 7 6-6-3 6 5-2-7 7Z`
            }).join("")}
          />
        ))}
      </g>
      <g id="japan-maple">
        <path d="M-10 11L-7 2-16-2-7-1-16-9-3-4-1-18 3-4 13-12 7-2 16-3 7 3 10 10 1 4-1 17-2 3Z" />
        <path stroke="#ffc973" strokeWidth=".8" d="M0 3L-1-13M0 1l10-10M0 1l-12-8" opacity=".65" />
      </g>
      <g id="japan-spray">
        <path d="M-65 15L7-49 52-45 82-18 36 33 5 32-21 53Z" fill="#a62a28" />
        {Array.from({ length: 48 }, (_, i) => {
          const x = Math.round(Math.sin(i * 2.4) * Math.sqrt(i) * 12)
          const y = Math.round(Math.cos(i * 2.4) * Math.sqrt(i) * 8)
          const colors = y < 0 ? ["#8f2526", "#b93227", "#dc3e20"] : ["#ea4f1d", "#ff8029", "#e13b19"]
          return (
            <use
              key={i}
              href="#japan-maple"
              fill={colors[i % 3]}
              transform={`translate(${x} ${y}) rotate(${i * 139}) scale(${1.45 - i % 4 * .17})`}
            />
          )
        })}
      </g>
      <g id="japan-pine">
        <path
          fill="#2e2a26"
          d="M-76 0C-18-26 15-93-27-119Q-88-153-97-221Q-55-146 2-157C67-174 56-212 12-242Q8-255 83-311L103-302 35-245Q85-218 134-257L104-223 81-207Q56-157 12-139Q38-107 137-154L175-196 158-153 219-162C159-135 140-106 45-104Q51-24 144-7L76-9 87 0Z"
        />
        <path
          fill="#845333"
          d="M-17-6Q52-85-13-136Q-20-144 16-145C46-159 99-210 26-236Q4-245 80-295L41-245C107-212 61-198 99-221Q74-164 23-140L52-129 144-146 105-127 37-121 50-71 19-97 22-43Z"
        />
        <path
          fill="none"
          stroke="#b07942"
          strokeWidth="3"
          d="M-31-16Q27-67-16-116M26-139Q79-172 70-219M63-123l61-10M63-47l31 25"
        />
        {[
          [36, -271, 1.2],
          [209, -165, .85],
          [111, -266, 1.05],
          [-93, -226, .8],
          [79, -325, 1.15],
          [162, -309, 1.03],
          [82, -349, .77],
          [120, -209, .77],
          [39, -158, .63],
          [-109, -169, .79],
          [177, -178, .61],
          [268, -165, .61]
        ].map(([x, y, size], i) => (
          <use key={i} href="#japan-crown" transform={`translate(${x} ${y}) scale(${size})`} />
        ))}
      </g>
    </defs>
  )
}

/** @internal */
export function Maple() {
  return (
    <>
      <path
        fill="#291f28"
        d="M1600 0v525Q1550 435 1572 349L1495 243 1416 185 1280 137 1232 141 1108 114 947 166 896 168 943 156 1063 111 1011 64 892 46 719 75 656 42 736 61 831 34 994 37 986 0H1037L1083 76 1259 99 1367 130 1322 48 1191 23 1160 0Z"
      />
      <path
        fill="#66382c"
        d="M1532 253L1406 160 1289 131 1418 153ZM1578 176L1490 126 1457 78 1432 22 1503 100 1526 141Z"
      />
      <g data-layer="Leaves">
        {[
          [709, 24, .74],
          [789, 47, .59],
          [882, 8, 1.13],
          [920, 80, .75],
          [1011, 28, 1.2],
          [1096, 94, 1],
          [1265, 114, 1.33],
          [1288, 23, 1.6],
          [1411, 132, 1.2],
          [1525, 203, 1.29],
          [1537, 58, 1.55],
          [994, 142, .8],
          [920, 152, .68],
          [1144, 11, 1.41],
          [1431, 22, 1.2],
          [1385, 194, .71],
          [1288, 195, .57],
          [1573, 276, .9]
        ].map(([x, y, s], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
            <use href="#japan-spray">
              <Motion
                layer="Leaves"
                as="animateTransform"
                attributeName="transform"
                type="rotate"
                values="-2 0 -45;1.8 0 -45;-2 0 -45"
                dur={8 + i % 5 + "s"}
                begin={-i % 9 + "s"}
                repeatCount="indefinite"
                calcMode="spline"
                keySplines=".4 0 .6 1;.4 0 .6 1"
              />
            </use>
          </g>
        ))}
        {Array.from({ length: 10 }, (_, i) => {
          const drift = 360 + i * 139 % 462
          const dur = 15 + i % 7 + "s"
          const begin = -i * 11 % 17 + "s"
          return (
            <g key={i} opacity="0">
              <Motion
                layer="Leaves"
                as="animateMotion"
                path={`M${988 + i * 107 % 610} 110c-170 155 -290 199 -260 289s-${drift} 181 -${drift - 130} 340`}
                dur={dur}
                begin={begin}
                repeatCount="indefinite"
              />
              <Motion
                layer="Leaves"
                as="animate"
                attributeName="opacity"
                values="0;1;1;0"
                keyTimes="0;.08;.9;1"
                dur={dur}
                begin={begin}
                repeatCount="indefinite"
              />
              <g>
                <Motion
                  layer="Leaves"
                  as="animateTransform"
                  attributeName="transform"
                  type="rotate"
                  from="0"
                  to="360"
                  dur={4 + i % 4 + "s"}
                  repeatCount="indefinite"
                />
                <use href="#japan-maple" fill={i % 2 ? "#ff8738" : "#ef4721"}>
                  <Motion
                    layer="Leaves"
                    as="animateTransform"
                    attributeName="transform"
                    type="scale"
                    values=".45 .46;.14 .46;.45 .46"
                    dur={3 + i % 3 + "s"}
                    repeatCount="indefinite"
                  />
                </use>
              </g>
            </g>
          )
        })}
      </g>
    </>
  )
}
