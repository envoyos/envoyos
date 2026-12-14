/**
 * Eroded basalt ridges and the port on the moon's edge.
 * @stability unstable
 * @since 0.0.1
 */
import { Motion } from "./Motion.tsx"

type Knots = ReadonlyArray<readonly [number, number]>

function Ridge({ peaks, paint, sun, shadow, roughness }: {
  peaks: Knots
  paint: string
  sun: string
  shadow: string
  roughness: number
}) {
  let contour = ""
  let bright = ""
  let deep = ""
  for (let i = 1; i < peaks.length; i++) {
    const [left, from] = peaks[i - 1]
    const [right, to] = peaks[i]
    let last = from
    for (let x = left; x < right; x += 3) {
      const y = Math.round(
        from + (to - from) * (x - left) / (right - left) +
          roughness * (Math.sin(x * 2) + Math.sin(x * .09) + Math.cos(x * .46))
      )
      const slope = last - y
      const width = x > 425 ? -1 : 1
      const length = Math.round((.5 + .5 * Math.sin(x * .043) + Math.cos(x * .17) * .4) * roughness * 7 + 10)
      if (slope * width > 0) {
        bright += "M" + x + " " + y + "l" + 7 * width + " -2l" + Math.round(length * .6) * width + " " + length + "Z"
      } else {
        deep += "M" + x + " " + y + "l" + 6 * width + " 3l" + Math.round(length * .2) * width + " " + length + "Z"
      }
      contour += "L" + x + " " + y
      last = y
    }
  }
  return (
    <g>
      <path d={"M-10 925" + contour + "L1610 920Z"} fill={paint} />
      <path d={bright} fill={sun} opacity=".3" />
      <path d={deep} fill={shadow} opacity=".48" />
    </g>
  )
}

function Relay() {
  return (
    <g transform="translate(1230 707)">
      <path
        fill="#161533"
        d="M-100 24H-74V2H-37V-24H-21V-71H-7V-130H-4V-172H0V-111H5V-72H17V-62H28V-52H19V-11H30V-40H39V-25H46V-4H72V-12H90V41H-100Z"
      />
      <path
        fill="#2a244d"
        d="M-47-13H-23V18H-47ZM-23-62H-7V5H-23ZM-7-114H-3V-80H-7ZM9-70H16V-50H9ZM-77 5H-47V30H-77Z"
      />
      <path fill="#ee8273" d="M-39-24H-21V-23H-37V-9H-39ZM-23-69H-21V-22H-23ZM-8-130H-6V-71H-8ZM-4-172H-3V-130H-4Z" />
      <path stroke="#171430" fill="none" strokeWidth="2" d="M-50 2V-63M-57 9V-28M-6-67V-142M15-53V-90M61 14V-53" />
      <path fill="#201836" d="M-77-56Q-41-31-26-69Q-48-61-77-56ZM42-16Q66-9 74-41Z" />
      <path
        fill="none"
        stroke="#ffc89a"
        strokeDasharray="4 2 1 4"
        strokeWidth="2"
        d="M-39-21H-21M-18-58H28M-64 7H-25M18-7H42M-9-84H-2"
      />
      <g data-layer="Explorer">
        <circle cx="-2" cy="-172" r="2.8" fill="#ffbb69" />
        <circle cx="-2" cy="-172" r="15" fill="url(#space-sun)">
          <Motion
            layer="Explorer"
            as="animate"
            attributeName="opacity"
            values=".1;1;.1;.1"
            keyTimes="0;.05;.14;1"
            dur="4s"
            repeatCount="indefinite"
          />
        </circle>
      </g>
    </g>
  )
}

/** @internal */
export function SpaceTerrain() {
  return (
    <>
      <defs>
        <linearGradient id="space-distance" x2="0" y2="1">
          <stop stopColor="#9b487c" />
          <stop offset="1" stopColor="#f4917a" />
        </linearGradient>
        <linearGradient id="space-mid" x2="0" y2="1">
          <stop stopColor="#352659" />
          <stop offset=".85" stopColor="#aa5074" />
        </linearGradient>
        <linearGradient id="space-close" x2=".18" y2="1">
          <stop stopColor="#291d43" />
          <stop offset=".76" stopColor="#161334" />
          <stop offset="1" stopColor="#0e102b" />
        </linearGradient>
      </defs>
      <path
        fill="#ffe2ad"
        opacity=".48"
        d="M34 671L474 671L571 670L480 674ZM372 680H677L409 683ZM497 623L822 620L710 625ZM268 615H386L344 617ZM934 647L1322 639L1158 645Z"
      />
      <circle cx="425" cy="699" r="34" fill="#fffee1" />
      <Ridge
        peaks={[
          [-6, 621],
          [93, 609],
          [152, 655],
          [235, 644],
          [289, 685],
          [404, 741],
          [501, 718],
          [522, 689],
          [580, 695],
          [630, 685],
          [688, 704],
          [761, 657],
          [773, 661],
          [782, 643],
          [810, 646],
          [832, 626],
          [862, 651],
          [890, 636],
          [940, 672],
          [1013, 686],
          [1160, 611],
          [1308, 607],
          [1378, 577],
          [1410, 616],
          [1466, 585],
          [1560, 594],
          [1608, 528]
        ]}
        paint="url(#space-distance)"
        roughness={2.4}
        sun="#ffb28a"
        shadow="#914371"
      />
      <Ridge
        peaks={[
          [-6, 591],
          [105, 614],
          [120, 649],
          [180, 666],
          [245, 664],
          [269, 708],
          [300, 711],
          [347, 758],
          [542, 748],
          [660, 725],
          [725, 730],
          [775, 704],
          [792, 681],
          [817, 689],
          [828, 711],
          [918, 683],
          [954, 694],
          [1010, 656],
          [1024, 651],
          [1037, 626],
          [1054, 647],
          [1096, 653],
          [1149, 684],
          [1241, 678],
          [1309, 680],
          [1459, 576],
          [1494, 602],
          [1609, 559]
        ]}
        paint="url(#space-mid)"
        roughness={3.7}
        sun="#ffac7a"
        shadow="#301f51"
      />
      <ellipse cx="420" cy="727" rx="411" ry="154" fill="url(#space-sun)" opacity=".36" />
      <Relay />
      <Ridge
        peaks={[
          [-6, 477],
          [48, 495],
          [76, 574],
          [104, 602],
          [114, 671],
          [210, 706],
          [236, 744],
          [286, 757],
          [402, 818],
          [504, 819],
          [634, 786],
          [694, 791],
          [750, 754],
          [788, 769],
          [917, 738],
          [960, 751],
          [1042, 717],
          [1093, 732],
          [1185, 710],
          [1240, 717],
          [1274, 702],
          [1346, 688],
          [1392, 646],
          [1475, 655],
          [1491, 625],
          [1577, 598],
          [1605, 604]
        ]}
        paint="url(#space-close)"
        roughness={4.8}
        sun="#ec7a75"
        shadow="#150e31"
      />
      <path fill="#ffb688" d="M890 767L1056 728L1127 738L1065 735ZM1189 737L1299 708L1255 724Z" opacity=".7" />
      <path
        stroke="#f7ad8e"
        strokeDasharray="2 4 7 7 1 4 1 6 3 2 1 8"
        strokeWidth="2"
        d="M815 789L1066 739L1094 742L1225 715L1269 726L1358 700 M967 773L1060 749L1100 751M240 761L321 791L400 812"
        fill="none"
      />
      <Ridge
        peaks={[
          [-6, 673],
          [106, 693],
          [125, 738],
          [196, 752],
          [220, 779],
          [327, 794],
          [394, 844],
          [582, 863],
          [700, 843],
          [802, 801],
          [868, 838],
          [982, 804],
          [1045, 810],
          [1082, 783],
          [1166, 792],
          [1227, 769],
          [1297, 761],
          [1333, 729],
          [1447, 709],
          [1456, 654],
          [1476, 644],
          [1481, 598],
          [1527, 638],
          [1545, 693],
          [1604, 704]
        ]}
        paint="#090b22"
        roughness={5.6}
        sun="#4b3868"
        shadow="#06081a"
      />
    </>
  )
}
