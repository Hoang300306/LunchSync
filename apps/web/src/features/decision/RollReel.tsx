import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import type { Dish } from '@lunchsync/contracts'
import type { RollVoice } from './rollAudio'

// Reel geometry must match the .reel-tile rules in style.css.
const TILE_WIDTH = 124
const TILE_GAP = 10
const STRIDE = TILE_WIDTH + TILE_GAP
const TILE_COUNT = 56
const WINNER_INDEX = 44
const RESULT_HOLD_MS = 1200
// Each tile plays a four-tick flutter (~146 ms). Capping the trigger rate at 120 ms keeps the
// fast part near the reference recording's ~33 ticks per second instead of stacking up.
const MIN_TICK_GAP_MS = 120

const EMOJI: Record<string, string> = {
  Cơm: '🍚',
  Bún: '🍜',
  Mì: '🍝',
  Phở: '🍲',
  'Bánh mì': '🥖',
  'Đồ uống': '🧋',
}

// Cubic bezier evaluator for the fast-start, long-tail deceleration of a case-opening reel.
function curve(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const derivativeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    let t = x
    for (let i = 0; i < 6; i++) {
      const dx = sampleX(t) - x
      if (Math.abs(dx) < 1e-5) break
      const slope = derivativeX(t)
      if (Math.abs(slope) < 1e-6) break
      t -= dx / slope
    }
    return sampleY(Math.min(1, Math.max(0, t)))
  }
}
const easeOut = curve(0.12, 0.8, 0.2, 1)

interface Props {
  dish: Dish
  pool: Dish[]
  voice: RollVoice | null
  soundOn: boolean
  onToggleSound: () => void
  onDone: () => void
}

export function RollReel({ dish, pool, voice, soundOn, onToggleSound, onDone }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const finishedRef = useRef(false)
  const landedRef = useRef(false)
  const settleRef = useRef<() => void>(() => {})
  const [landed, setLanded] = useState(false)

  const finish = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    onDone()
  }, [onDone])

  const tiles = useMemo(() => {
    const list: Dish[] = []
    const start = Math.floor(Math.random() * pool.length)
    for (let i = 0; i < TILE_COUNT; i++) list.push(pool[(start + i) % pool.length] ?? dish)
    list[WINNER_INDEX] = dish
    return list
  }, [dish, pool])

  useEffect(() => {
    const viewport = viewportRef.current
    const strip = stripRef.current
    if (!viewport || !strip) return
    const center = viewport.clientWidth / 2
    const jitter = (Math.random() * 2 - 1) * (TILE_WIDTH / 2 - 26)
    const target = center - jitter - (WINNER_INDEX * STRIDE + TILE_WIDTH / 2)
    const duration = 4300 + Math.random() * 800
    let frame = 0
    let timer = 0
    let lastTile = -1
    let lastTick = 0
    let stopped = false
    const place = (x: number) => {
      strip.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)'
    }
    const reveal = () => {
      if (stopped) return
      stopped = true
      cancelAnimationFrame(frame)
      place(target)
      landedRef.current = true
      setLanded(true)
      voice?.reveal()
      timer = window.setTimeout(finish, RESULT_HOLD_MS)
    }
    settleRef.current = reveal
    place(0)
    const started = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / duration)
      const x = target * easeOut(progress)
      place(x)
      const tile = Math.floor((center - x) / STRIDE)
      if (tile !== lastTile) {
        lastTile = tile
        if (tile >= 0 && tile < TILE_COUNT && now - lastTick >= MIN_TICK_GAP_MS) {
          lastTick = now
          voice?.tick()
        }
      }
      if (progress < 1) frame = requestAnimationFrame(step)
      else reveal()
    }
    frame = requestAnimationFrame(step)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [voice, finish])

  const skip = useCallback(() => {
    if (landedRef.current) finish()
    else settleRef.current()
  }, [finish])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [skip])

  return (
    <div className="reel-overlay" role="dialog" aria-modal="true" aria-label="Quay món" onClick={skip}>
      <div className="reel-card">
        <div className="spread">
          <h2>{landed ? 'Kết quả quay' : 'Đang quay…'}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label={soundOn ? 'Tắt tiếng khi quay' : 'Bật tiếng khi quay'}
            aria-pressed={soundOn}
            onClick={(event) => {
              event.stopPropagation()
              onToggleSound()
            }}
          >
            {soundOn ? <Volume2 /> : <VolumeX />}
          </button>
        </div>
        <div className="reel-viewport" ref={viewportRef}>
          <div className="reel-strip" ref={stripRef}>
            {tiles.map((item, index) => (
              <div key={index} className={'reel-tile' + (landed && index === WINNER_INDEX ? ' winner' : '')}>
                <span className="reel-emoji" aria-hidden="true">
                  {EMOJI[item.category] ?? '🍽️'}
                </span>
                <strong>{item.name}</strong>
                <small>{item.category}</small>
              </div>
            ))}
          </div>
          <span className={'reel-marker' + (landed ? ' done' : '')} aria-hidden="true" />
        </div>
        <p className="reel-hint" role="status" aria-live="polite">
          {landed ? dish.name + ' · ' + dish.category : 'Bấm vào bất kỳ đâu để bỏ qua'}
        </p>
      </div>
    </div>
  )
}
