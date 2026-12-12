import { memo } from 'react'

// The middle of each ridge dissolves into unpainted paper. Keep the menu side
// open, and let the gorge and the river draw the eye towards the rising sun.
const ridges = [
  'M-25 382 46 363 92 389 120 385 170 443 253 457 354 459 476 418 537 437 611 407 652 388 671 389 710 338 736 345 776 301 811 339 850 350 865 395 888 383 911 402 956 341 999 319 1020 282 1036 301 1087 264 1106 207 1138 218 1178 177 1210 190 1247 152 1288 200 1321 187 1419 151 1470 204V571H-25Z',
  'M-25 486 39 444 72 466 116 458 174 494 361 560 509 514 557 462 605 469 635 448 688 453 770 388 801 402 844 420 896 461 985 407 1014 414 1037 357 1055 375 1080 325 1121 318 1157 254 1180 279 1199 266 1216 301 1267 258 1348 231 1390 138 1424 113 1470 127V630H-25Z',
  'M-25 633 123 591 207 627 490 609 613 578 702 515 747 512 789 476 810 481 844 459 890 491 921 535 982 502 998 459 1028 442 1053 453 1081 389 1119 405 1184 353 1227 360 1262 306 1281 250 1298 243 1313 265 1353 175 1390 161 1413 189 1470 98V657H-25Z',
]

function Landscape() {
  return (
    <svg
      className="title-landscape"
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ts-wash" x2="0" y2="1">
          <stop stopColor="#243937" />
          <stop offset=".65" stopColor="#55625a" stopOpacity=".55" />
          <stop offset="1" stopColor="#a8a891" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ts-paper">
          <stop stopColor="#f8eed7" stopOpacity=".25" />
          <stop offset=".2" stopColor="#fbf2dc" stopOpacity=".98" />
          <stop offset=".38" stopColor="#fbf2dc" stopOpacity=".97" />
          <stop offset=".59" stopColor="#f6ecd3" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ts-sun" x2=".12" y2="1">
          <stop stopColor="#b43d27" />
          <stop offset="1" stopColor="#da7240" stopOpacity=".64" />
        </linearGradient>
        <linearGradient id="ts-water" x2="0" y2="1">
          <stop stopColor="#b5bca8" stopOpacity="0" />
          <stop offset="1" stopColor="#728e86" stopOpacity=".78" />
        </linearGradient>
        <radialGradient id="ts-cloud">
          <stop stopColor="#fff6df" stopOpacity=".95" />
          <stop offset="1" stopColor="#fff6df" stopOpacity="0" />
        </radialGradient>
        <filter id="ts-edge" colorInterpolationFilters="sRGB">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".055 .028"
            numOctaves="4"
            seed="7"
            result="rock"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="rock"
            scale="46"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id="ts-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".57"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <path id="ts-bird" d="M-19 -7Q-9 -10 0 -1 Q5 -10 17 -11 Q7 -8 1 3Q-10 -6 -19 -7" />
        <g id="ts-pine">
          <path d="M-2 0 1 -41 -5 -71 -2 -105 0 -72 5 -44 3 0Z" />
          <path d="M-3 -106 -12 -91 -8 -93 -23 -82 -12 -83 -17 -79 0 -84 12 -80 7 -84 17 -83 5 -94 9 -92Z M-1 -78 -19 -70 -31 -62 -20 -64 -23 -60 -9 -64 -17 -58 0 -66 21 -61 16 -65 27 -63 9 -74Z M2 -60 -13 -53 -17 -54 -35 -43 -21 -46 -29 -39 -8 -46 -11 -43 3 -50 15 -43 12 -46 30 -42 21 -48 34 -44 19 -54Z" />
          <path d="M7 -46 -18 -34 -25 -35 -36 -28 -25 -30 -31 -25 -11 -32 4 -39 21 -33 31 -34 38 -31 28 -39 14 -41Z" />
        </g>
        <g id="ts-banner">
          <path d="M-2 0 -1 -211 -5 -214 0 -228 5 -214 2 -211 3 0Z" fill="#272a24" />
          <g className="title-fabric">
            <path
              d="M0 -204Q-63 -221 -94 -204T-164 -201Q-144 -184 -113 -193T0 -198M0 -199Q-41 -211 -83 -193T-159 -183L-131 -163 -146 -136Q-111 -125 -83 -140T0 -139Z"
              fill="#963023"
            />
            <path
              d="M-6 -195Q-43 -205 -83 -188T-147 -178L-124 -164 -136 -139Q-108 -134 -84 -145T-6 -143Z"
              fill="none"
              stroke="#e3c27f"
              strokeWidth="1.5"
            />
            <path
              d="M-39 -201Q-21 -183 -42 -145L-58 -145Q-39 -165 -51 -199M-102 -186 -90 -139 -105 -133 -110 -183"
              opacity=".17"
            />
            <text
              x="-68"
              y="-155"
              className="title-han"
              textAnchor="middle"
              transform="rotate(-9 -68 -162)"
            >
              漢
            </text>
          </g>
        </g>
      </defs>
      <circle className="morning-sun" cx="922" cy="237" r="83" fill="url(#ts-sun)" />
      <g className="title-drift">
        <ellipse cx="816" cy="276" rx="207" ry="15" fill="url(#ts-cloud)" />
        <ellipse cx="984" cy="299" rx="243" ry="20" fill="url(#ts-cloud)" />
      </g>
      <g filter="url(#ts-edge)" fill="url(#ts-wash)">
        {ridges.map((d, i) => (
          <path key={d} d={d} opacity={0.28 + i * 0.21} />
        ))}
        <path d="M1460 180 1401 262 1385 337 1332 356 1308 411 1238 427 1213 461 1162 452 1095 528 1048 511 1033 553 974 573 951 620 1460 730Z" />
        <path d="M1460 298 1413 389 1352 422 1328 505 1276 507 1237 536 1155 547 1050 630 1460 770Z" />
        <path
          d="M-20 458 34 483 52 522 146 601 526 601 659 549 718 572 795 569 882 628 -20 782Z"
          opacity=".62"
        />
      </g>
      <g className="title-drift" fill="url(#ts-cloud)">
        <ellipse cx="1112" cy="465" rx="289" ry="39" />
        <ellipse cx="847" cy="556" rx="250" ry="35" />
        <ellipse cx="1346" cy="355" rx="192" ry="24" />
      </g>
      <g className="mountain-birds" fill="#313833">
        <use href="#ts-bird" transform="translate(759 210) rotate(-9) scale(.9)" />
        <use href="#ts-bird" transform="translate(817 183) rotate(18) scale(.6)" />
        <use href="#ts-bird" transform="translate(728 241) rotate(11) scale(.46)" />
        <use href="#ts-bird" transform="translate(786 224) rotate(6) scale(.38)" />
        <use href="#ts-bird" transform="translate(866 188) rotate(-22) scale(.31)" />
      </g>
      <path fill="url(#ts-water)" d="M0 590H1440V900H0Z" />
      <g className="river-glints" fill="#fff4d5" opacity=".8">
        {Array.from({ length: 42 }, (_, i) => (
          <ellipse
            key={i}
            cx={918 + Math.sin(17 * i) * (i * 5 + 77)}
            cy={625 + i * 6}
            rx={12 + ((i * 47) % 81)}
            ry={0.7 + i * 0.019}
          />
        ))}
      </g>
      <path
        d="M1110 608 1220 574 1450 513V654L1272 656 1251 652 1006 651 1158 640 1080 630 1100 622 978 617Z"
        fill="#46554b"
        opacity=".77"
      />
      <path
        d="M-15 576 538 600 686 622 712 639 820 649 780 653 863 657 728 661 771 673 512 708 -15 774Z"
        fill="#53625a"
        opacity=".68"
      />
      <g fill="#354640" opacity=".74">
        {Array.from({ length: 37 }, (_, i) => (
          <use
            key={i}
            href="#ts-pine"
            transform={`translate(${1111 + i * 10} ${614 - i * 2.5}) scale(${0.2 + ((i * 17) % 24) / 51})`}
          />
        ))}
      </g>
      <rect width="1440" height="900" fill="url(#ts-paper)" />
      <path
        fill="#424d43"
        d="M-15 622 65 717 104 709 154 742 172 740 244 764 335 758 379 774 461 779 572 809 610 808 696 821 549 823 512 838 235 837 -15 897Z"
      />
      <g fill="#2b3731">
        <use href="#ts-pine" transform="translate(23 743) rotate(-9) scale(1.9)" />
        <use href="#ts-pine" transform="translate(74 743) scale(1.2)" />
        <use href="#ts-pine" transform="translate(111 758) rotate(9) scale(.87)" />
        <use href="#ts-pine" transform="translate(153 767) scale(.65)" />
        <use href="#ts-pine" transform="translate(207 781) scale(.46)" />
      </g>
      <path
        d="M1450 559 1403 618 1354 624 1307 684 1220 705 1190 725 1143 716 1059 753 1002 748 948 775 893 782 934 788 1035 788 1077 814 953 843 810 855 775 900H1450Z"
        fill="#343932"
      />
      <use href="#ts-banner" transform="translate(1116 742) rotate(-6) scale(.6)" />
      <use href="#ts-banner" transform="translate(1340 709) rotate(3) scale(.96)" />
      <use href="#ts-banner" transform="translate(1241 742) rotate(-4) scale(1.61)" />
      <path
        d="M-25 689 73 764 225 780 251 801 367 812 399 846 555 865 629 910H-25ZM1446 653 1359 692 1348 725 1264 733 1180 795 1103 804 1035 841 965 848 852 902H1446Z"
        fill="#232c27"
      />
      <rect
        width="1440"
        height="900"
        filter="url(#ts-grain)"
        opacity=".15"
        style={{ mixBlendMode: 'multiply' }}
      />
    </svg>
  )
}

export const TitleLandscape = memo(Landscape)
