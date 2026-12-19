import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bike, MapPin, ShoppingBag, Volume2, VolumeX } from 'lucide-react'
import type { Dish } from '@lunchsync/contracts'
import { dishLinks, saveShopeeArea, savedShopeeArea, shopeeFoodLink } from './dishLinks'
import { shopeeAreas } from './shopeeAreas'
import type { RollVoice } from './rollAudio'

// Reel geometry must match the .reel-tile rules in style.css.
const TILE_WIDTH = 124
const TILE_GAP = 10
const STRIDE = TILE_WIDTH + TILE_GAP
const TILE_COUNT = 56
const WINNER_FIRST = 34
const WINNER_CHOICES = 11
// Timing copied from the CS2 case-opening profile used by the reference project: progress is
// 1 - (1 - p)^friction, so the reel starts near 16 tiles/s and then crawls for a long tail.
const MIN_DURATION_MS = 6000
const DURATION_SPREAD_MS = 1400
const MIN_FRICTION = 2.7
const FRICTION_SPREAD = 0.6
// One tick burst is ~146 ms; the guard only stops duplicate triggers on very fast crossings.
const MIN_TICK_GAP_MS = 35

const EMOJI: Record<string, string> = {
  Cơm: '🍚',
  Bún: '🍜',
  Mì: '🍝',
  Phở: '🍲',
  'Bánh mì': '🥖',
  'Đồ uống': '🧋',
}

interface Props {
  dish: Dish
  pool: Dish[]
  voice: RollVoice | null
  soundOn: boolean
  onToggleSound: () => void
  onDone: () => void
  canAccept?: boolean
  onAccept?: () => void
}

export function RollReel({ dish, pool, voice, soundOn, onToggleSound, onDone, canAccept, onAccept }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const finishedRef = useRef(false)
  const landedRef = useRef(false)
  const settleRef = useRef<() => void>(() => {})
  const [landed, setLanded] = useState(false)
  const [shopeeOpen, setShopeeOpen] = useState(false)
  const [area, setArea] = useState(savedShopeeArea)
  const winnerIndex = useMemo(() => WINNER_FIRST + Math.floor(Math.random() * WINNER_CHOICES), [])

  const finish = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    onDone()
  }, [onDone])

  const tiles = useMemo(() => {
    const list: Dish[] = []
    const start = Math.floor(Math.random() * pool.length)
    for (let i = 0; i < TILE_COUNT; i++) list.push(pool[(start + i) % pool.length] ?? dish)
    list[winnerIndex] = dish
    return list
  }, [dish, pool, winnerIndex])

  useEffect(() => {
    const viewport = viewportRef.current
    const strip = stripRef.current
    if (!viewport || !strip) return
    const center = viewport.clientWidth / 2
    const jitter = (Math.random() * 2 - 1) * (TILE_WIDTH / 2 - 26)
    const target = center - jitter - (winnerIndex * STRIDE + TILE_WIDTH / 2)
    const duration = MIN_DURATION_MS + Math.random() * DURATION_SPREAD_MS
    const friction = MIN_FRICTION + Math.random() * FRICTION_SPREAD
    let frame = 0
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
    }
    settleRef.current = reveal
    place(0)
    const started = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / duration)
      const x = target * (1 - Math.pow(1 - progress, friction))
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
    }
  }, [voice, finish, winnerIndex])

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

  const links = dishLinks(dish.name)

  return (
    <div className="reel-overlay" role="dialog" aria-modal="true" aria-label="Quay món" onClick={skip}>
      <div className="reel-card" onClick={landed ? (event) => event.stopPropagation() : undefined}>
        <div className="spread">
          <div>
            {landed && <span className="reel-kicker">Món nhóm vừa quay</span>}
            <h2>{landed ? dish.name : 'Đang quay…'}</h2>
            {landed && <small className="reel-category">{dish.category}</small>}
          </div>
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
              <div key={index} className={'reel-tile' + (landed && index === winnerIndex ? ' winner' : '')}>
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
        <p className="sr-only" role="status" aria-live="polite">
          {landed ? 'Kết quả: ' + dish.name + ', nhóm ' + dish.category : 'Đang quay món'}
        </p>
        {landed ? (
          <>
            <div className="reel-links">
              <span className="muted">Tìm quán:</span>
              <a className="button soft reel-link" href={links.maps} target="_blank" rel="noreferrer">
                <MapPin /> Google Maps
              </a>
              <a className="button soft reel-link" href={links.grabFood} target="_blank" rel="noreferrer">
                <Bike /> GrabFood
              </a>
              <button
                type="button"
                className="button soft reel-link"
                aria-expanded={shopeeOpen}
                onClick={() => setShopeeOpen((open) => !open)}
              >
                <ShoppingBag /> ShopeeFood
              </button>
            </div>
            {shopeeOpen && (
              <div className="reel-area">
                <label>
                  Khu vực giao hàng ShopeeFood
                  <select
                    value={area}
                    onChange={(event) => {
                      setArea(event.target.value)
                      saveShopeeArea(event.target.value)
                    }}
                  >
                    <option value="">Chọn khu vực</option>
                    {shopeeAreas.map((item) => (
                      <option key={item.slug} value={item.slug}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                {area ? (
                  <a
                    className="button primary reel-link"
                    href={shopeeFoodLink(dish.name, area)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Tìm trên ShopeeFood
                  </a>
                ) : (
                  <button type="button" className="button primary reel-link" disabled>
                    Tìm trên ShopeeFood
                  </button>
                )}
              </div>
            )}
            <div className="row">
              {canAccept && onAccept && (
                <button
                  type="button"
                  className="button primary grow"
                  onClick={() => {
                    onAccept()
                    finish()
                  }}
                >
                  Chọn {dish.name}
                </button>
              )}
              <button type="button" className="button outline grow" onClick={finish}>
                Đóng
              </button>
            </div>
          </>
        ) : (
          <p className="reel-hint">Bấm vào bất kỳ đâu để bỏ qua</p>
        )}
      </div>
    </div>
  )
}
