import { useState } from 'react'
import {
  Armchair, ReceiptText,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Activity,
  SkipForward,
} from 'lucide-react'
import { names, audit, type Frame } from './engine'
import { scenarios, type ScenarioId } from './scenarios'

const colors = ['#b29aff', '#5fd7fc', '#ffad69']
const pixels = [
  [
    '      ff      ',
    '      ss      ',
    '  ssssssssss  ',
    ' sfhhhhhhhhfs ',
    ' sffffffffffs ',
    'sfddddddddddfs',
    'sfddhhddhhddfs',
    'sfddffddffddfs',
    ' sdddddddddds ',
    '  sffffffffs  ',
    '    sssssss   ',
    ' ssfffdfffss  ',
    ' fsffdddffsf  ',
    ' ssffffffsss  ',
    '   ss  ss     ',
  ],
  [
    '   h      h   ',
    '   f      f   ',
    '  sffffffffs  ',
    ' sfhhhhhhhhfs ',
    'sffddddddddffs',
    'sfddddddddddfs',
    'sfddfhddhfddfs',
    'sfddffddffddfs',
    'sffddddddddffs',
    ' ssffffffffss ',
    '    ssssss    ',
    '  sffhddhffs  ',
    ' sfssfhhfssfs ',
    ' ss sffffs ss ',
    '    ss  ss    ',
  ],
  [
    '  ff      ff  ',
    '  sff    ffs  ',
    '  sffffffffs  ',
    ' sfhhhhhhhhfs ',
    ' shfffffffffs ',
    ' fsddddddddsf ',
    'sfddhhddhhddfs',
    'sfddffddffddfs',
    ' ssddddddddss ',
    '  sffhhhhffs  ',
    '   ssssssss   ',
    ' sffhffffhffs ',
    ' fsffddddffsf ',
    ' ss sffffs ss ',
    '    ss  ss    ',
  ],
]
export function Bot({ id }: { id: number }) {
  return (
    <svg
      className="bot"
      aria-hidden="true"
      viewBox="0 0 16 17"
      shapeRendering="crispEdges"
      style={{ color: colors[id] }}
    >
      {pixels[id].map((line, y) =>
        [...line].map(
          (char, x) =>
            char !== ' ' && (
              <rect
                key={x}
                x={1 + x}
                y={1 + y}
                width="1"
                height="1"
                fill={
                  char === 'd'
                    ? '#10141f'
                    : char === 'h'
                      ? '#efffff'
                      : 'currentColor'
                }
                opacity={char === 's' ? 0.65 : 1}
              />
            ),
        ),
      )}
    </svg>
  )
}

function Hub({refunds}:{refunds:boolean}) {
  return (
    <svg className="hub" viewBox="0 0 160 150" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="slab">
          <stop stopColor="#287766" />
          <stop offset=".49" stopColor="#104a45" />
          <stop offset=".51" stopColor="#0d3b3c" />
          <stop offset="1" stopColor="#106357" />
        </linearGradient>
        <linearGradient id="top" x2="1" y2="1">
          <stop stopColor="#55eac2" />
          <stop offset="1" stopColor="#136458" />
        </linearGradient>
      </defs>
      {[44, 22, 0].map((d) => (
        <g
          transform={'translate(0 ' + d + ')'}
          key={d}
          stroke="#62f6cb"
          strokeWidth="1.5"
          strokeLinejoin="round"
        >
          <path
            fill="url(#slab)"
            d="M14 48V61Q14 65 19 68L74 96Q80 99 86 96L141 68Q146 65 146 61V48Z"
          />
          <path
            fill={d ? '#113b38' : 'url(#top)'}
            d="M74 13Q80 10 86 13L141 41Q151 47 141 53L86 81Q80 84 74 81L19 53Q9 47 19 41Z"
          />
          <path
            d="M32 66l10 5m4 2 3 1.5"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      ))}
      {refunds ? <g transform="translate(80 47) scale(1.5 .85) rotate(-20)" fill="none" stroke="#e0fff8" strokeWidth="3">
        <circle r="15"/><path d="M5 -6 H-2 A3 3 0 0 0 -2 0 H2 A3 3 0 0 1 2 6 H-5 M0 -10 V10"/>
      </g> : <path
        fill="#d9fff8"
        d="M55 36L61 33L87 38L99 32Q107 29 110 32Q113 35 105 40L94 45L95 60L88 64L79 50L66 55L64 60L59 62L56 55L45 50L51 47L61 49L74 43Z"
      />}
    </svg>
  )
}

export const clock = (ms: number) =>
  String(Math.floor(ms / 60000)).padStart(2, '0') +
  ':' +
  String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
  '.' +
  Math.floor((ms % 1000) / 100)
type Props = {
  scenario: ScenarioId
  frame: Frame
  time: number
  duration: number
  playing: boolean
  readOnly?:boolean
  speed?: number
  onSpeed?: (v: number) => void
  onSeek?: (v: number) => void
  onPlay?: () => void
  onStep?: () => void
}
export function Arena({
  scenario,
  frame,
  time,
  duration,
  playing,
  readOnly,
  speed,
  onSpeed,
  onSeek,
  onPlay,
  onStep,
}: Props) {
  const [wide, setWide] = useState(false)
  const { byTarget, checks } = audit(frame.ledger,scenario)
  const spec = scenarios[scenario]
  const refunds = scenario==='refunds'
  const state = playing
    ? 'Running'
    : time === duration
      ? 'Complete'
      : time
        ? 'Paused'
        : 'Ready'
  return (
    <section
      className={
        'panel arena ' + (wide ? 'wide ' : '') + (playing ? 'running' : '')
      }
      onKeyDown={(e) => {
        if (e.key === 'Escape') setWide(false)
      }}
    >
      <header>
        <h2>
          <Activity />
          Live arena
        </h2>
        <span className="status">
          <i />
          {state}
        </span>
        <button
          className="icon right"
          title={wide ? 'Exit expanded view' : 'Expand arena'}
          onClick={() => setWide(!wide)}
        >
          {wide ? <Minimize2 /> : <Maximize2 />}
        </button>
      </header>
      <div className="field">
        <div className="column agents">
          {names.map((name, i) => (
            <div
              className={'node ' + (frame.agent === i ? 'active' : '')}
              key={name}
              style={{ color: colors[i] }}
            >
              <Bot id={i} />
              <div>
                <strong>{name}</strong>
                <small
                  className={
                    ['Conflict', 'Offline', 'Timed out'].includes(
                      frame.statuses[i],
                    )
                      ? 'red'
                      : ''
                  }
                >
                  {frame.statuses[i]}
                </small>
              </div>
              <b />
            </div>
          ))}
        </div>
        <div className="wires">
          <svg
            viewBox="0 0 400 300"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <path
                  className={frame.agent === i ? 'hot' : ''}
                  stroke={colors[i]}
                  d={
                    'M0 ' +
                    (50 + 100 * i) +
                    ' C115 ' +
                    (50 + 100 * i) +
                    ' 86 150 200 150'
                  }
                />
                <path
                  className={frame.target === i ? 'hot' : ''}
                  stroke={byTarget[i].length > 1 ? '#ff7889' : '#55eac2'}
                  d={
                    'M200 150 C314 150 285 ' +
                    (50 + 100 * i) +
                    ' 400 ' +
                    (50 + 100 * i)
                  }
                />
              </g>
            ))}
          </svg>
          <div className="core">
            <Hub refunds={refunds} />
            <strong>{spec.hub}</strong>
          </div>
        </div>
        <div className="column tickets">
          {spec.resources.map((seat, i) => {
            const rows = byTarget[i],
              conflict = rows.some(row=>checks[row.agent].issues.length>0)
            return (
              <div
                key={seat}
                className={
                  'node ' +
                  (conflict ? 'red' : rows.length ? 'taken' : '') +
                  (frame.target === i ? ' active' : '')
                }
              >
                <b />
                <div className="seat">
                  {refunds ? <ReceiptText/> : <Armchair />}
                </div>
                <div>
                  <strong>{seat}</strong>
                  <small>
                    {refunds ? rows.reduce((n,w)=>n+w.units,0)+' / '+spec.tasks[i].units+' cr' : conflict
                      ? rows.length + ' tickets'
                      : rows.length
                        ? names[rows[0].agent]
                        : 'Available'}
                  </small>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      {!readOnly && <footer>
        <button
          className="icon"
          title={playing ? 'Pause' : 'Play'}
          onClick={onPlay}
        >
          {playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <button
          className="icon"
          disabled={time === duration}
          title="Next event"
          onClick={onStep}
        >
          <SkipForward />
        </button>
        <code>{clock(time)}</code>
        <input
          type="range"
          aria-label="Replay timeline"
          min="0"
          max={duration}
          step="50"
          value={time}
          onChange={(e) => onSeek?.(+e.target.value)}
          style={{
            background:
              'linear-gradient(to right,var(--mint) ' +
              (time / duration) * 100 +
              '%, #343b47 0)',
          }}
        />
        <code>{clock(duration)}</code>
        <select
          value={speed}
          aria-label="Playback speed"
          onChange={(e) => onSpeed?.(+e.target.value)}
        >
          {[0.5, 1, 2, 4].map((v) => (
            <option value={v} key={v}>
              {v}×
            </option>
          ))}
        </select>
      </footer>}
    </section>
  )
}
