import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Check, Dices, History, Plus, Square, SquareCheck, Trash2, Vote, Volume2, VolumeX } from 'lucide-react'
import type { Dish, Favorite, RollHistoryEntry } from '@lunchsync/contracts'
import { request, useAction, useResource } from '../../shared/api/client'
import { useRoom } from '../../shared/realtime/room'
import { Dialog, ErrorNote, MenuLink, Pending, countdown, localInput } from '../../shared/ui/controls'
import { Link, navigate } from '../../shared/ui/navigation'
import { dishEmoji } from './dishEmoji'
import { RollReel } from './RollReel'
import { openRollVoice, type RollVoice } from './rollAudio'

const SOUND_KEY = 'lunchsync:roll-sound'
// The reveal sample runs for about 4.1 s; let its tail finish after the overlay closes.
const REVEAL_TAIL_MS = 4400

function soundPreference() {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off'
  } catch {
    return true
  }
}

function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function Decision() {
  const { room, base, refresh, revision } = useRoom()
  const dishes = useResource<Dish[]>('/dishes')
  const rolls = useResource<RollHistoryEntry[]>(base + '/rolls', revision)
  const allDishes = useMemo(() => dishes.data ?? [], [dishes.data])
  const categories = useMemo(() => [...new Set(allDishes.map((item) => item.category))], [allDishes])
  const counts = useMemo(() => {
    const result: Record<string, number> = {}
    for (const item of allDishes) result[item.category] = (result[item.category] ?? 0) + 1
    return result
  }, [allDishes])
  // null means "not touched yet": every category is selected.
  const [picked, setPicked] = useState<string[] | null>(null)
  const [viewCategory, setViewCategory] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [soundOn, setSoundOn] = useState(soundPreference)
  const [reel, setReel] = useState<{ dish: Dish; pool: Dish[]; rollId: string } | null>(null)
  const voice = useRef<RollVoice | null>(null)
  const { run, error, busy } = useAction()
  const dish = room.rolledDish
  const selected = picked ?? categories
  const allChecked = categories.length > 0 && categories.every((name) => selected.includes(name))
  const rollList = rolls.data ?? []
  const latestRoll = rollList[0]
  const rollCount = latestRoll?.rollNumber ?? 0
  const subtitle = latestRoll
    ? latestRoll.participantId === room.me.id
      ? `Bạn vừa quay · Lần ${latestRoll.rollNumber}`
      : `${latestRoll.displayName} vừa quay ra ${latestRoll.dishName}`
    : dish
      ? 'Kết quả mới nhất của nhóm'
      : ''

  function toggleAll() {
    setPicked(allChecked ? [] : categories)
  }

  function toggleCategory(name: string) {
    setPicked(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name])
  }

  useEffect(() => () => voice.current?.close(), [])

  const releaseVoice = useCallback((tailMs = 0) => {
    const current = voice.current
    if (!current) return
    if (tailMs <= 0) {
      voice.current = null
      current.close()
      return
    }
    window.setTimeout(() => {
      if (voice.current === current) {
        voice.current = null
        current.close()
      }
    }, tailMs)
  }, [])

  const finishReel = useCallback(() => {
    setReel(null)
    releaseVoice(REVEAL_TAIL_MS)
  }, [releaseVoice])

  function toggleSound() {
    const next = !soundOn
    setSoundOn(next)
    try {
      localStorage.setItem(SOUND_KEY, next ? 'on' : 'off')
    } catch {
      // Private browsing can block storage; the choice then lasts until reload.
    }
    voice.current?.setEnabled(next)
  }

  function roll() {
    if (busy || reel) return
    // Open the audio context inside the click handler so browsers allow the sound.
    releaseVoice()
    voice.current = openRollVoice(soundOn)
    const chosen = categories.filter((name) => selected.includes(name))
    const pool = allDishes.filter((item) => chosen.includes(item.category))
    void run(async () => {
      try {
        if (!chosen.length) throw new Error('Chọn ít nhất một nhóm món để quay.')
        const rolled = await request<Dish & { rollId?: string }>(base + '/roll', 'POST', { categories: chosen })
        // Never show a dish outside the ticked categories, e.g. against an older API process.
        if (!chosen.includes(rolled.category)) {
          throw new Error('Món nhận được không thuộc nhóm đã chọn. Hãy khởi động lại máy chủ rồi thử lại.')
        }
        // The pick stays hidden from the room until this client reveals it.
        const reveal = async () => {
          if (rolled.rollId) await request(base + '/roll/reveal', 'POST', { rollId: rolled.rollId }).catch(() => undefined)
          refresh()
        }
        if (prefersReducedMotion() || pool.length < 2 || !rolled.rollId) {
          await reveal()
          voice.current?.reveal()
          releaseVoice(REVEAL_TAIL_MS)
          return
        }
        setReel({ dish: rolled, pool, rollId: rolled.rollId })
      } catch (rollError) {
        releaseVoice()
        throw rollError
      }
    })
  }

  function acceptRoll(target: Dish) {
    void run(async () => {
      await request(base + '/roll/accept', 'POST', { dishId: target.id })
      refresh()
      navigate(base)
    })
  }
  return (
    <section className="panel stack">
      <h2>Quay món</h2>
      <div className="category-filter" role="group" aria-labelledby="category-filter-title">
        <div className="category-head">
          <span className="category-title" id="category-filter-title">
            Nhóm món <span className="muted">· {categories.length} nhóm</span>
          </span>
          <button type="button" className="category-all" onClick={toggleAll}>
            {allChecked ? <SquareCheck aria-hidden="true" /> : <Square aria-hidden="true" />}
            {allChecked ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
          </button>
        </div>
        <div className="category-list">
          {categories.map((name) => {
            const checked = selected.includes(name)
            return (
              <div
                className={'category-pill' + (checked ? ' selected' : '')}
                key={name}
                onClick={() => toggleCategory(name)}
              >
                <button
                  type="button"
                  className="category-toggle"
                  aria-label={name}
                  aria-pressed={checked}
                  onClick={(event) => {
                    event.stopPropagation()
                    toggleCategory(name)
                  }}
                >
                  {checked ? <SquareCheck aria-hidden="true" /> : <Square aria-hidden="true" />}
                  <span aria-hidden="true">{dishEmoji(name)}</span>
                  <span className="category-name-text">{name}</span>
                </button>
                <button
                  type="button"
                  className="category-count"
                  aria-label={'Xem món nhóm ' + name}
                  onClick={(event) => {
                    event.stopPropagation()
                    setViewCategory(name)
                  }}
                >
                  · {counts[name]} món
                </button>
              </div>
            )
          })}
        </div>
      </div>
      {categories.length > 0 && !selected.length && (
        <p className="muted" role="status">
          Chọn ít nhất một nhóm món để quay.
        </p>
      )}
      <ErrorNote error={dishes.error} retry={dishes.refresh} />
      <div className="highlight decision-result">
        <div className="spread">
          <button type="button" className="history-button" onClick={() => setHistoryOpen(true)}>
            <History aria-hidden="true" /> Lịch sử quay{rollCount ? ` (${rollCount})` : ''}
          </button>
          <button
            type="button"
            className="icon-button sound-button"
            aria-label={soundOn ? 'Tắt tiếng khi quay' : 'Bật tiếng khi quay'}
            aria-pressed={soundOn}
            onClick={toggleSound}
          >
            {soundOn ? <Volume2 /> : <VolumeX />}
          </button>
        </div>
        <div className="center stack">
          <Dices size={37} />
          <h2>{dish?.name ?? 'Hôm nay ăn gì?'}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      <button className="button primary" disabled={busy || !!reel || !selected.length} onClick={roll}>
        {dish ? 'Quay lần nữa' : 'Quay ngay'}
      </button>
      {dish && room.me.isHost && !room.poll && (
        <button className="button soft" disabled={busy} onClick={() => acceptRoll(dish)}>
          Chọn {dish.name}
        </button>
      )}
      {room.me.isHost && room.state === 'DRAFT' && (
        <Link className="button outline" href={base + '/poll/new'}>
          <Vote /> Tạo bình chọn
        </Link>
      )}
      <ErrorNote error={error} />
      {reel && (
        <RollReel
          dish={reel.dish}
          pool={reel.pool}
          voice={voice.current}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          onDone={finishReel}
          onReveal={() => {
            void request(base + '/roll/reveal', 'POST', { rollId: reel.rollId })
              .catch(() => undefined)
              .then(() => refresh())
          }}
          canAccept={room.me.isHost && !room.poll}
          onAccept={() => acceptRoll(reel.dish)}
        />
      )}
      {viewCategory && (
        <Dialog title={'Món nhóm ' + viewCategory} close={() => setViewCategory(null)}>
          <p className="muted">{counts[viewCategory] ?? 0} món trong nhóm này.</p>
          <ul className="category-dishes">
            {allDishes
              .filter((item) => item.category === viewCategory)
              .map((item) => (
                <li key={item.id}>
                  <span aria-hidden="true">{dishEmoji(item.category)}</span> {item.name}
                </li>
              ))}
          </ul>
          <button type="button" className="button" onClick={() => setViewCategory(null)}>
            Đóng
          </button>
        </Dialog>
      )}
      {historyOpen && (
        <Dialog title="Lịch sử quay" close={() => setHistoryOpen(false)}>
          {!rollList.length ? (
            <p className="muted">Chưa có lượt quay nào trong phòng này.</p>
          ) : (
            <ul className="roll-history">
              {rollList.map((entry, index) => (
                <li key={entry.id}>
                  <div className="grow">
                    <strong>{entry.dishName}</strong>
                    <small>
                      {entry.participantId === room.me.id ? entry.displayName + ' (bạn)' : entry.displayName} · Lần{' '}
                      {entry.rollNumber}
                    </small>
                  </div>
                  {index === 0 && <span className="tag">Mới nhất</span>}
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="button" onClick={() => setHistoryOpen(false)}>
            Đóng
          </button>
        </Dialog>
      )}
    </section>
  )
}

export function PollForm() {
  const { room, base, refresh, now } = useRoom()
  const { run, busy, error } = useAction()
  const favorites = useResource<Favorite[]>('/me/favorites')
  const [rows, setRows] = useState([
    { restaurantName: '', deepLink: '' },
    { restaurantName: '', deepLink: '' },
  ])
  const [deadline] = useState(() =>
    localInput(Math.min(now + 10 * 60_000, (now + Date.parse(room.cutOffTime)) / 2)),
  )
  function setRow(index: number, field: 'restaurantName' | 'deepLink', value: string) {
    setRows((r) => r.map((row, i) => (i === index ? { ...row, [field]: value } : row)))
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const deadline = String(new FormData(e.currentTarget).get('deadline'))
    void run(async () => {
      const votingDeadline = new Date(deadline)
      if (votingDeadline.getTime() <= now || votingDeadline.getTime() >= Date.parse(room.cutOffTime)) {
        throw new Error('Hạn bình chọn phải sau hiện tại và trước giờ chốt đơn.')
      }
      const candidates = rows.map((r) => ({
        restaurantName: r.restaurantName.trim(),
        deepLink: r.deepLink.trim() || undefined,
      }))
      await request(base + '/polls', 'POST', { candidates, votingDeadline: votingDeadline.toISOString() })
      refresh()
      navigate(base, true)
    })
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>Bình chọn quán ăn</h2>
      {!!favorites.data?.length && (
        <div className="row">
          {favorites.data.map((f) => (
            <button
              key={f.id}
              type="button"
              className="button soft"
              onClick={() => {
                const index = rows.findIndex((r) => !r.restaurantName && !r.deepLink)
                const entry = { restaurantName: f.name, deepLink: f.deepLink || '' }
                setRows(index === -1 ? [...rows, entry] : rows.map((r, i) => (i === index ? entry : r)))
              }}
            >
              <Plus /> {f.name}
            </button>
          ))}
        </div>
      )}
      {rows.map((r, i) => (
        <div key={i} className="stack compact">
          <div className="row">
            <label className="grow">
              Quán {i + 1}
              <input
                required
                pattern=".*\S.*"
                maxLength={150}
                value={r.restaurantName}
                onChange={(e) => setRow(i, 'restaurantName', e.target.value)}
              />
            </label>
            {rows.length > 2 && (
              <button
                className="icon-button self-end"
                type="button"
                aria-label={'Xóa quán ' + (i + 1)}
                onClick={() => setRows(rows.filter((_, j) => i !== j))}
              >
                <Trash2 />
              </button>
            )}
          </div>
          <input
            type="url"
            pattern="https://.*"
            maxLength={500}
            aria-label={'Liên kết quán ' + (i + 1)}
            placeholder="Link thực đơn https://… (tùy chọn)"
            value={r.deepLink}
            onChange={(e) => setRow(i, 'deepLink', e.target.value)}
          />
        </div>
      ))}
      <button
        type="button"
        className="text-link"
        onClick={() => setRows([...rows, { restaurantName: '', deepLink: '' }])}
      >
        <Plus /> Thêm quán
      </button>
      <label>
        Hạn bình chọn
        <input required name="deadline" type="datetime-local" defaultValue={deadline} />
      </label>
      <ErrorNote error={error} />
      <button className="button primary" disabled={busy}>
        Bắt đầu bình chọn
      </button>
    </form>
  )
}

export function PollView() {
  const { room, base, refresh, now } = useRoom()
  const { run, error, busy } = useAction()
  const [closing, setClosing] = useState(false)
  const poll = room.poll
  if (!poll) return <Pending refresh={refresh} />
  const remaining = Date.parse(poll.votingDeadline) - now
  const total = poll.options.reduce((a, b) => a + b.votes, 0)
  const best = Math.max(...poll.options.map((o) => o.votes))
  const leaders = poll.options.filter((o) => o.votes === best)
  const endpoint = '/polls/' + poll.id
  function close(optionId?: string) {
    void run(async () => {
      await request(endpoint + '/close', 'POST', optionId ? { mode: 'HOST_CHOICE', optionId } : { mode: 'RANDOM' })
      refresh()
      setClosing(false)
    })
  }
  return (
    <section className="panel stack">
      <div className="spread">
        <h2>Bình chọn quán</h2>
        <strong className="tag">{countdown(remaining)}</strong>
      </div>
      <p className="muted">{total} phiếu · Bạn có thể đổi lựa chọn trước khi hết giờ.</p>
      {poll.options.map((o) => (
        <div className="stack compact" key={o.id}>
          <button
            className="vote"
            aria-pressed={poll.myVote === o.id}
            disabled={busy || remaining <= 0}
            onClick={() =>
              run(async () => {
                await request(endpoint + '/vote', 'PUT', { optionId: o.id })
                refresh()
              })
            }
          >
            <span className="spread">
              <strong>{o.restaurantName}</strong>
              <span className="row">
                {poll.myVote === o.id && <Check size={18} />} {o.votes} phiếu
              </span>
            </span>
            <progress value={o.votes} max={total || 1} />
          </button>
          <MenuLink href={o.deepLink} />
        </div>
      ))}
      {!closing && <ErrorNote error={error} />}
      {room.me.isHost && (
        <button className="button primary" disabled={busy || remaining <= 0} onClick={() => setClosing(true)}>
          Chốt bình chọn
        </button>
      )}
      <Link href={base + '/decision'} className="text-link">
        <Dices /> Quay món gợi ý
      </Link>
      {closing && (
        <Dialog title="Chốt bình chọn?" close={() => setClosing(false)}>
          {leaders.length > 1 ? (
            <>
              <p>Các quán sau đang hòa. Bạn chọn quán hoặc để LunchSync bốc thăm.</p>
              {leaders.map((o) => (
                <button key={o.id} disabled={busy} className="button soft" onClick={() => close(o.id)}>
                  {o.restaurantName}
                </button>
              ))}
            </>
          ) : (
            <p>Quán dẫn đầu là {leaders[0]?.restaurantName}.</p>
          )}
          <button className="button primary" disabled={busy} onClick={() => close()}>
            {leaders.length > 1 ? 'Bốc thăm' : 'Chốt và mở đặt món'}
          </button>
          <ErrorNote error={error} />
        </Dialog>
      )}
    </section>
  )
}
