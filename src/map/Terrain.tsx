import { memo } from 'react'

// All landmarks use the same coordinates as the five interactive zones.
// Reuse brush shapes through <use> so the scenery stays static between turns.
export const Terrain = memo(function Terrain({ id }: { id: string }) {
  const symbol = (name: string) => '#' + id + name
  const ink = (name: string) => 'url(' + symbol(name) + ')'
  return (
    <g aria-hidden="true" pointerEvents="none">
      <defs>
        <linearGradient id={id + 'wash'} x2="0" y2="1">
          <stop stopColor="#435650" stopOpacity=".89" />
          <stop offset=".53" stopColor="#74816b" stopOpacity=".55" />
          <stop offset="1" stopColor="#969c80" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id + 'jade'} x2="1" y2=".3">
          <stop stopColor="#729794" />
          <stop offset=".6" stopColor="#99b0a4" />
          <stop offset="1" stopColor="#d1d2b5" />
        </linearGradient>
        <radialGradient id={id + 'cloud'}>
          <stop stopColor="#fff9e5" stopOpacity=".92" />
          <stop offset="1" stopColor="#fff9e5" stopOpacity="0" />
        </radialGradient>
        <g id={id + 'ridge'}>
          <path
            fill={ink('wash')}
            d="M-105 97Q-71 83-64 61L-54 55Q-51 39-40 35L-34 28L-25 30L-16 17L-12 4L-6 3L0 0L7 6L15 26L20 28L26 42L39 37L43 40L51 57Q56 55 66 69L77 74L100 98Z"
          />
          <path
            fill="#42584e"
            opacity=".33"
            d="M-98 94L-66 71L-52 58L-33 30L-24 34L-8 16L-1 1L-4 28L-14 37L-17 55L-25 59L-45 79L-37 64L-55 78Z"
          />
          <path
            fill="none"
            stroke="#394b41"
            strokeWidth="1.3"
            strokeLinejoin="round"
            d="M-89 88L-64 64L-53 56L-48 44L-34 29L-24 31L-17 18L-12 5L0 1L6 6L16 28L20 30L26 43L39 38L44 42L50 56L61 64M-1 4L-8 22L-20 37L-27 56L-38 69M3 12L8 29L16 39L21 54M39 40L32 50L25 68"
          />
          <path
            fill="none"
            stroke="#e7dfbd"
            opacity=".65"
            strokeWidth="1.7"
            d="M0 6L1 24L-5 40L-3 45L-12 59M9 37L10 53L7 66M34 53L29 69"
          />
          <path
            fill="none"
            stroke="#374d42"
            opacity=".65"
            d="M-11 10L-13 19L-18 30M-32 34L-40 48L-48 54M-36 47L-49 60M-19 44L-27 62L-38 74M-1 27L-8 44M18 33L25 48M40 44L47 62M33 54L28 63L25 69"
          />
          <path
            fill="#30433c"
            d="M-8 1l3 4-4 1-2-2ZM-36 28l4-2 4 5-7 1ZM-51 45l6-6-2 5ZM13 27l5-1 3 4-7 1ZM37 35l7 2-3 4-5-2Z"
          />
        </g>
        <g id={id + 'grass'} stroke="#7b8053" fill="none" strokeLinecap="round">
          <path d="M0 0l-6-5M2 1L1-8M4 0l6-5M11-1l3-2M16-1l2-4M-10 3Q0 1 18 2M23 1h9" />
        </g>
        <g id={id + 'pines'}>
          <path d="M-8 0L-9-18M0 0L2-29M9 0L11-14" stroke="#564b37" strokeWidth="1.6" />
          <path
            fill="#354c40"
            d="M-9-23L-14-15L-11-16L-17-9L-14-10L-19-5L-5-6L-5-12L-9-17L-6-16ZM2-36L-4-25L-1-26L-8-18L-4-19L-10-11L-5-13L-13-6L10-7L4-15L9-13L4-22L8-20L4-27L6-26ZM11-20L7-13L9-14L4-7L8-8L4-3L19-4L13-10L16-9Z"
          />
          <path
            fill="#98a075"
            d="M2-32L-2-25L1-26L-5-19L2-22ZM-12-10L-8-17L-8-12ZM11-16L7-8L11-10Z"
          />
          <path stroke="#435a4a" d="M-20 0Q-8-4 20-1M-12 2H10" />
        </g>
        <g id={id + 'tent'} stroke="#6e5740" strokeWidth="1" strokeLinejoin="round">
          <path d="M-19 0L-9-8L0-24L8-10L20 0Q4 4-19 0Z" fill="#e8d7ac" />
          <path d="M0-24L6-1L20 0L9-10ZM-2-12L-7 1L3 1Z" fill="#876b49" />
          <path d="M0-23V-30M-11-6L-18 4M13-5L18 4" />
        </g>
        <pattern id={id + 'stakes'} width="9" height="24" patternUnits="userSpaceOnUse" y="0">
          <path d="M0 24V5L4 0L8 6V24" fill="#9d7955" stroke="#503c2e" />
          <path d="M2 6V24" stroke="#d1b082" />
        </pattern>
        <g id={id + 'gate'} stroke="#513c31" strokeWidth="1.7">
          <path d="M-18 0V-38H18V0H13V-20H-14V0Z" fill="#977451" />
          <path d="M-28-35Q-20-35-10-46H10Q19-36 28-35Q12-32-28-35Z" fill="#544939" />
          <path d="M-15-30H15M-14-26H14M-11-33V-21M-4-33V-21M4-33V-21M11-33V-21" />
        </g>
      </defs>

      <rect width="918" height="364" fill="#f1e7cd" />
      <path fill="#dcd5ae" opacity=".52" d="M0 176Q190 120 334 139T658 115T918 118V364H0Z" />
      <g opacity=".39">
        <use href={symbol('ridge')} transform="translate(259 -12) scale(1.4 .86)" />
        <use href={symbol('ridge')} transform="translate(382 -8) scale(1.1 .8)" />
        <use href={symbol('ridge')} transform="translate(571 -17) scale(1.65 .97)" />
        <use href={symbol('ridge')} transform="translate(749 3) scale(1.37 .82)" />
        <use href={symbol('ridge')} transform="translate(908 -30) scale(1.7 1.2)" />
      </g>
      <g opacity=".81">
        <use href={symbol('ridge')} transform="translate(363 18) scale(-.91 .73)" />
        <use href={symbol('ridge')} transform="translate(464 5) scale(1.27 .96)" />
        <use href={symbol('ridge')} transform="translate(538 30) scale(.88 .69)" />
        <use href={symbol('ridge')} transform="translate(642 11) scale(-1 .75)" />
        <use href={symbol('ridge')} transform="translate(833 23) scale(1.08 .87)" />
        <use href={symbol('ridge')} transform="translate(910 48) scale(-.93 1)" />
        <use href={symbol('ridge')} transform="translate(25 49) scale(-1.07 .93)" />
      </g>
      <g fill={ink('cloud')} className="map-cloud">
        <ellipse cx="484" cy="51" rx="133" ry="10" />
        <ellipse cx="607" cy="42" rx="100" ry="6" />
        <ellipse cx="712" cy="56" rx="174" ry="16" />
        <ellipse cx="410" cy="80" rx="151" ry="20" />
      </g>
      <path
        d="M0 139C130 150 30 234 188 246S337 219 448 243S694 234 795 207S874 222 918 206M0 146C122 159 36 245 189 250S334 225 449 248S698 240 796 214S874 227 918 210"
        fill="none"
        stroke="#9e945f"
        opacity=".42"
      />
      <path
        d="M-2 114C73 123 112 145 81 196S24 273-2 282"
        fill={ink('jade')}
        stroke="#5f7e74"
        strokeWidth="1.6"
      />
      <path
        d="M-5 122C53 128 109 150 70 200S37 251-5 270M-5 130C25 134 88 144 57 192S16 248-9 265M-14 149Q63 155 9 213"
        fill="none"
        stroke="#fffbe6"
        strokeWidth="1.9"
        className="map-current"
      />
      <path
        d="M-2 139Q94 150 37 218M-4 156Q47 159 19 191M-4 232L22 209M60 220L82 188M63 138L80 148"
        fill="none"
        stroke="#587c78"
      />
      <path d="M35 259Q73 238 96 183L93 203L77 220L69 236Z" fill="#798958" />
      <path
        fill="none"
        stroke="#aea66f"
        opacity=".52"
        d="M106 197Q144 219 202 206T319 184Q359 180 439 202T536 200M119 209Q151 229 215 213T324 191Q364 186 444 209T521 214M148 148Q205 143 251 154T356 152M429 160Q481 167 514 144"
      />
      <g opacity=".72">
        {[
          [134, 203],
          [168, 148],
          [228, 179],
          [254, 224],
          [312, 151],
          [403, 206],
          [446, 170],
          [480, 219],
          [525, 152],
          [679, 235],
          [810, 135],
          [783, 227],
        ].map(([x, y]) => (
          <use
            key={x}
            href={symbol('grass')}
            transform={`translate(${x} ${y}) scale(${y % 2 ? 0.64 : 0.87})`}
          />
        ))}
      </g>
      <use href={symbol('pines')} transform="translate(75 244) scale(.84)" />
      <use href={symbol('pines')} transform="translate(47 260) scale(.57)" />
      <use href={symbol('pines')} transform="translate(314 65) scale(.73)" />
      <use href={symbol('pines')} transform="translate(341 62) scale(.47)" />
      <use href={symbol('pines')} transform="translate(891 123) scale(1.04)" />
      <use href={symbol('pines')} transform="translate(868 133) scale(.65)" />
      <use href={symbol('ridge')} transform="translate(713 133) scale(-1.17 .98)" />
      <use href={symbol('ridge')} transform="translate(660 172) scale(.79 .66)" />
      <use href={symbol('ridge')} transform="translate(906 176) scale(.96 .78)" />
      <use href={symbol('pines')} transform="translate(731 209) scale(.84)" />
      <use href={symbol('pines')} transform="translate(755 212) scale(.52)" />
      <use href={symbol('pines')} transform="translate(650 219) scale(.62)" />
      <use href={symbol('pines')} transform="translate(901 238) scale(.79)" />
      <use href={symbol('pines')} transform="translate(391 144) scale(.62)" />
      <use href={symbol('pines')} transform="translate(410 145) scale(.46)" />
      <use href={symbol('tent')} transform="translate(60 54) scale(.7)" />

      <path
        d="M-5 326Q188 267 377 281T680 266Q832 228 936 286V377H-5Z"
        fill="#ad8a5b"
        opacity=".17"
      />
      <g opacity=".75">
        {[19, 52, 89, 247, 287, 466, 505, 588, 624, 658, 880, 913].map((x, i) => (
          <use
            key={x}
            href={symbol('tent')}
            transform={`translate(${x} ${338 + (i % 3) * 7}) scale(${i % 2 ? 0.74 : 0.86})`}
          />
        ))}
      </g>
      <g transform="translate(0 251)">
        <rect width="296" height="24" fill={ink('stakes')} />
        <rect x="332" width="586" height="24" fill={ink('stakes')} />
        <path d="M0 10H296M332 10H918M0 21H296M332 21H918" stroke="#604732" strokeWidth="3" />
        <path d="M0 9H296M332 9H918M0 20H296M332 20H918" stroke="#ccad7c" />
        <use href={symbol('gate')} transform="translate(314 27) scale(.85)" />
        <use href={symbol('gate')} transform="translate(28 16) scale(.68)" />
        <use href={symbol('gate')} transform="translate(897 16) scale(.68)" />
      </g>
    </g>
  )
})
