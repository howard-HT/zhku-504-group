import { useId, useState } from 'react'
import { Terrain } from './Terrain'
import type { GameState, Zone } from '../core/types'
import { campStampOf, formationLabel, zoneLabel } from '../ui/status'

const ZONE_TIP: Readonly<Record<Zone, string>> = {
  approach: '道外：汉军出发区，R1–R2 在此侦察与筹备，粮道由此离场。',
  pass: '井陉道：狭道车不得方轨，R3 通过此区进入背水岸，轻骑可由间道转入山后。',
  bank: '背水岸：正面接战区，水在后无退路；R7–R11 汉赵主力于此拉锯，离营深度决定赵军回援快慢。',
  hills: '山后：隐蔽草坡，赵军不可见；汉军轻骑于此待命，仅可由隐蔽路径直扑赵营后方。',
  camp: '赵营 / 旗台：赵军壁垒与旗台所在；R9 夺营、R10 换汉帜是取胜的必要条件。',
}

interface ZoneMapProps {
  readonly state: GameState
}

const zones = [
  { name: 'approach', x: 108, y: 36, bounds: [52, 4, 264, 60] },
  { name: 'pass', x: 110, y: 103, bounds: [51, 72, 283, 60] },
  { name: 'hills', x: 638, y: 100, bounds: [600, 60, 262, 73] },
  { name: 'bank', x: 119, y: 178, bounds: [85, 146, 530, 84] },
  { name: 'camp', x: 61, y: 304, bounds: [6, 249, 906, 109] },
] as const

interface TokenProps {
  unit: 'han-main' | 'han-cavalry' | 'zhao-main'
  position: readonly [number, number]
  strength: number
  subtitle: string
  hidden?: boolean
  defeated?: boolean
}

function Token({ unit, position: [x, y], strength, subtitle, hidden, defeated }: TokenProps) {
  const zhao = unit === 'zhao-main'
  const cavalry = unit === 'han-cavalry'
  const max = zhao ? 6 : 3
  const color = zhao ? '#973c2c' : '#2c5061'
  return (
    <g
      data-unit={unit}
      className="map-piece"
      color={color}
      style={{ transform: `translate(${x}px, ${y}px)`, opacity: defeated ? 0.7 : 1 }}
    >
      <path d="M18 5H167L173 11V48L167 54H18Z" fill="#634731" opacity=".25" />
      <path
        d="M18 2H167L173 8V45L167 51H18Z"
        fill="#fff7e4"
        stroke="currentColor"
        strokeDasharray={hidden ? '4 2' : undefined}
      />
      <circle
        key={x + ':' + y + ':' + strength}
        className="arrival-ring"
        cx="20"
        cy="26"
        r="22"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        opacity="0"
      />
      <circle cx="20" cy="29" r="22" fill="#513d28" />
      <circle cx="20" cy="26" r="22" fill="currentColor" stroke="#dcca9e" strokeWidth="2" />
      <circle
        cx="20"
        cy="26"
        r="17.5"
        fill="none"
        stroke="#f8ebc9"
        strokeDasharray={hidden ? '3 3' : undefined}
      />
      <text className="map-glyph" x="20" y="33" textAnchor="middle">
        {zhao ? '赵' : cavalry ? '骑' : '汉'}
      </text>
      <text x="49" y="22" className="map-unit-title">
        {zhao ? '赵军主力' : cavalry ? '汉军轻骑' : '汉军主力'}
      </text>
      <g key={strength} className="map-reveal">
        {Array.from({ length: max }, (_, i) => (
          <circle
            key={i}
            cx={163 - (max - i - 1) * 8.4}
            cy="17"
            r="3.1"
            fill={i < strength ? 'currentColor' : 'none'}
            stroke="currentColor"
          />
        ))}
      </g>
      <text
        className="map-unit-detail"
        x="49"
        y="41"
        textLength={subtitle.length >= 7 ? 114 : undefined}
        lengthAdjust="spacingAndGlyphs"
      >
        {strength}/{max} · {subtitle}
      </text>
    </g>
  )
}

function Forces({ state }: ZoneMapProps) {
  const { hanMain: main, hanCavalry: cavalry, zhaoMain: zhao } = state
  const atCamp = cavalry.zone === 'camp'
  const positions = { approach: [139, 7], pass: [156, 74], bank: [158, 164] } as const
  const riderStatus =
    cavalry.status === 'destroyed'
      ? '已歼'
      : atCamp
        ? '入营'
        : (cavalry.hidden ? '隐蔽 · ' : '') + (cavalry.committed ? '受命' : '待命')
  const zhaoStatus = zhao.routed
    ? '已溃'
    : zhao.escaped
      ? '退走'
      : zhao.zone === 'camp'
        ? '未出营'
        : zhao.cutOff
          ? '回援受阻'
          : zhao.engaged
            ? '接战'
            : '出营'
  return (
    <>
      <Token
        unit="han-main"
        position={positions[main.zone]}
        strength={main.strength}
        subtitle={formationLabel(state) + (main.engaged ? ' · 接战' : '')}
      />
      <Token
        unit="han-cavalry"
        position={atCamp ? [532, 282] : [676, 68]}
        strength={cavalry.strength}
        subtitle={riderStatus}
        hidden={cavalry.hidden && !cavalry.committed}
        defeated={cavalry.status === 'destroyed'}
      />
      <Token
        unit="zhao-main"
        position={zhao.zone === 'bank' ? [351, 164] : [336, 282]}
        strength={zhao.strength}
        subtitle={zhaoStatus}
        defeated={zhao.escaped || zhao.routed}
      />
    </>
  )
}

function ZhaoCamp({ state }: ZoneMapProps) {
  const { captured, flag, guard } = state.zhaoCamp
  const count = captured ? 0 : guard
  const stamp = campStampOf(state)
  const label =
    flag === 'full' ? '汉帜' : flag === 'partial' ? '半汉帜' : captured ? '待换旗' : '赵帜'
  const note =
    flag === 'full'
      ? '全换汉帜'
      : flag === 'partial'
        ? '已换半旗'
        : captured
          ? '已夺营 · 旗未换'
          : '旗未换 · 未夺营'
  return (
    <g data-unit="zhao-camp">
      <g transform="translate(61 332) rotate(-4)">
        <rect
          x="-28"
          y="-15"
          width="56"
          height="27"
          rx="2"
          fill="#fcf0d8"
          stroke="#963422"
          strokeWidth="1.6"
        />
        <text className="map-vermilion" textAnchor="middle" y="5">
          {captured ? '已夺营' : stamp.label}
        </text>
      </g>
      <g transform="translate(127 287)">
        {[0, 1, 2].map((i) => (
          <path
            key={i}
            transform={`translate(${i * 24} 0)`}
            d="M0 4L9 0L18 4V13Q17 19 9 23Q0 18 0 13Z"
            fill={i < count ? '#8f3c29' : '#f6ead0'}
            stroke="#753723"
            strokeDasharray={i < count ? undefined : '3 2'}
          />
        ))}
        <text x="33" y="42" className="map-unit-title" textAnchor="middle">
          守军 {count}/3
        </text>
      </g>
      <text x="256" y="305" className="map-route-label" textAnchor="middle">
        {captured ? '营门已破' : state.zhaoCamp.retaken ? '回援夺回' : stamp.note}
      </text>
      <g data-testid="camp-flag-tower" transform="translate(725 283)">
        <path d="M-5 49H45L49 55H-9Z" fill="#67503e" />
        <path d="M0 50V-6" stroke="#493c2d" strokeWidth="2.8" />
        <g key={label} className="map-reveal flag-rise">
          <path
            d="M2-4Q12-8 23-3T46-4L39 11L46 25Q33 31 21 25T2 24Z"
            fill={flag !== 'none' ? '#2c5061' : captured ? '#6e604b' : '#973c2c'}
          />
          <text x="19" y="18" className="map-glyph" textAnchor="middle">
            {flag !== 'none' ? '汉' : captured ? '待' : '赵'}
          </text>
        </g>
        <text x="58" y="18" className="map-unit-title">
          旗台 · {label}
        </text>
        <text x="58" y="41" className="map-unit-detail">
          {note}
        </text>
      </g>
    </g>
  )
}

function Routes({ state, id }: ZoneMapProps & { id: string }) {
  const sortie = state.zhaoMain.zone === 'bank'
  const isRaid = state.hanCavalry.committed && state.hanCavalry.zone === 'hills'
  const tip = 'url(#' + id + 'tip)'
  return (
    <g>
      <defs>
        <marker
          id={id + 'tip'}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M0 0L10 5L0 10L2 5Z" fill="#524734" />
        </marker>
      </defs>
      <g fill="none" stroke="#574831" strokeWidth="1.8" markerEnd={tip}>
        <path d="M78 28Q45 12 9 21" strokeDasharray="4 4" />
        <path d="M106 47Q99 63 109 83" />
        <path d="M108 115Q105 137 120 158" />
        <path d="M335 102Q432 83 478 102T602 97" strokeDasharray="6 5" />
        <path
          d="M848 119Q867 162 839 183T812 247"
          strokeDasharray="6 5"
          className={isRaid ? 'map-trail' : undefined}
        />
        <path
          d="M313 237Q319 229 362 219"
          stroke={sortie ? '#973c2c' : undefined}
          strokeWidth={sortie ? 3 : 1.8}
        />
        {state.zhaoMain.engaged && !state.zhaoCamp.captured && (
          <path d="M374 224Q352 237 338 245" strokeDasharray="3 3" stroke="#973c2c" />
        )}
      </g>
      <g className="map-route-label" textAnchor="middle">
        <text x="27" y="43">
          粮道
        </text>
        <text x="472" y="89">
          间道 · 仅轻骑
        </text>
        <text x="807" y="164">
          隐蔽路径
        </text>
        {sortie && (
          <text x="429" y="241" className="map-vermilion">
            出营 {state.zhaoSortie === 'partial' ? '4/6' : '6/6'}
          </text>
        )}
      </g>
    </g>
  )
}

function Depth({ state }: ZoneMapProps) {
  const depth = state.zhaoMain.depth
  return (
    <g>
      <text className="map-route-label" x="575" y="136" textAnchor="middle">
        离营深度
      </text>
      <path d="M553 152V208" stroke="#765c3c" />
      {['近壁', '中段', '临水'].map((label, i) => (
        <g key={label} transform={`translate(553 ${152 + 28 * i})`}>
          <circle r="3" fill="#c3b796" stroke="#786145" />
          <text x="12" y="5" className={depth === i ? 'map-vermilion' : 'map-unit-detail'}>
            {label} {i}
          </text>
        </g>
      ))}
      <circle
        data-testid="depth-indicator"
        cx="553"
        cy={152 + 28 * depth}
        r="6"
        fill="#9f3621"
        stroke="#fff6d9"
        strokeWidth="2"
      />
    </g>
  )
}

export function ZoneMap({ state }: ZoneMapProps) {
  const id = useId()
  const [hovered, setHovered] = useState<Zone | null>(null)
  const [focused, setFocused] = useState<Zone | null>(null)
  const activeZone = hovered ?? focused

  return (
    <section className="panel map-panel">
      <div className="panel-head">
        <h2>井陉口舆图</h2>
        <span className="note">汉军 · 青黛&emsp;赵军 · 朱砂</span>
      </div>
      <svg
        viewBox="0 0 918 364"
        role="img"
        aria-label={`井陉口舆图：道外、井陉道、背水岸、山后、赵营旗台。汉军主力在${zoneLabel(state.hanMain.zone)}，汉军轻骑在${zoneLabel(state.hanCavalry.zone)}，赵军主力在${zoneLabel(state.zhaoMain.zone)}，守军 ${state.zhaoCamp.captured ? 0 : state.zhaoCamp.guard}/3。`}
      >
        <Terrain id={id} />
        <Routes state={state} id={id} />
        <ZhaoCamp state={state} />
        <Depth state={state} />
        <Forces state={state} />
        {zones.map(({ name, x, y, bounds: [left, top, width, height] }) => (
          <g
            key={name}
            data-zone={name}
            className={activeZone === name ? 'map-zone is-active' : 'map-zone'}
            tabIndex={0}
            role="group"
            aria-label={ZONE_TIP[name]}
            onMouseEnter={() => setHovered(name)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setFocused(name)}
            onBlur={() => setFocused(null)}
          >
            <rect x={left} y={top} width={width} height={height} rx="12" />
            <text x={x} y={y} textAnchor="middle">
              {name === 'camp' ? '赵营' : zoneLabel(name)}
            </text>
          </g>
        ))}
      </svg>
      <div className="legend">
        {activeZone !== null ? (
          <span className="map-tip" data-testid="map-zone-tip">
            {ZONE_TIP[activeZone]}
          </span>
        ) : (
          <>
            <span>● 兵力&emsp;○ 已损</span>
            <span>实线 正面&emsp;虚线 间道或粮道</span>
            <span className="fine">悬停或聚焦地名，查看地形</span>
          </>
        )}
      </div>
    </section>
  )
}
