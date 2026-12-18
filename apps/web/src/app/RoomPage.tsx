import { useEffect, useMemo, useState } from 'react'
import {
  Banknote,
  Bell,
  ChevronRight,
  Clock3,
  Dices,
  Link2,
  ListChecks,
  Plus,
  QrCode,
  Settings2,
  UsersRound,
  Vote,
  X,
} from 'lucide-react'
import QRCode from 'qrcode'
import type { Room } from '@lunchsync/contracts'
import { request, useAction, useResource } from '../shared/api/client'
import { RoomContext, useRealtime, useRoom } from '../shared/realtime/room'
import {
  CopyButton,
  Dialog,
  ErrorNote,
  MenuLink,
  Pending,
  countdown,
  localDate,
  money,
} from '../shared/ui/controls'
import { Back, Link } from '../shared/ui/navigation'
import { statusLabel } from '../features/session/Home'
import { Settings } from '../features/session/Settings'
import { Decision, PollForm, PollView } from '../features/decision/Decision'
import { Board, OrderSummary } from '../features/order/Orders'
import { Bill, Settlement } from '../features/billing/Bill'
import { PaymentProfile, PersonalPayment, Reconciliation } from '../features/billing/Payments'

function Invitation() {
  const { room } = useRoom()
  const link = new URL('/join/' + room.pin, window.location.origin).href
  const [image, setImage] = useState('')
  const [show, setShow] = useState(false)
  useEffect(() => {
    QRCode.toDataURL(link, { width: 240, margin: 2 })
      .then(setImage)
      .catch(() => setImage(''))
  }, [link])
  return (
    <section className="panel stack">
      <div className="spread">
        <h3>Mã phòng</h3>
        <span className="pin">{room.pin}</span>
      </div>
      <div className="row">
        <button className="button soft grow" onClick={() => setShow(true)}>
          <QrCode /> Mời bằng QR
        </button>
        <CopyButton value={link} label="Chép link" className="button outline grow" />
      </div>
      {show && (
        <Dialog title="Mời vào phòng" close={() => setShow(false)}>
          <div className="stack center">
            <h3>{room.name}</h3>
            {image && <img width={240} height={240} src={image} alt="Mã QR vào phòng" />}
            <strong className="pin">{room.pin}</strong>
            <span className="muted break-all">
              <Link2 className="inline" size={16} /> {link}
            </span>
            <CopyButton value={link} label="Sao chép đường dẫn" />
          </div>
        </Dialog>
      )}
    </section>
  )
}

function RoomSide() {
  const { room, base } = useRoom()
  const { state, me } = room
  const active = state !== 'CLOSED' && state !== 'CANCELLED'
  return (
    <aside className="stack">
      {active && <Invitation />}
      {me.isHost && active && (
        <div className="stack compact">
          <Link className="tool-link" href={base + '/payment-profile'}>
            <Banknote /> Tài khoản nhận tiền <ChevronRight />
          </Link>
          {state !== 'SETTLING' && (
            <Link className="tool-link" href={base + '/settings'}>
              <Settings2 /> Cài đặt phòng <ChevronRight />
            </Link>
          )}
        </div>
      )}
      <section className="panel stack">
        <h3 className="row">
          <UsersRound size={19} /> Thành viên ({room.participants.length})
        </h3>
        <ul className="stack compact">
          {room.participants.map((p) => (
            <li className="row" key={p.id}>
              <span className="avatar" aria-hidden="true">
                {p.displayName.charAt(0).toUpperCase()}
              </span>
              <span>
                {p.displayName} {p.id === me.id && <small>(bạn)</small>}
              </span>
              {p.isHost && <small className="tag ml-auto">Chủ phòng</small>}
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}

function Draft() {
  const { room, base, refresh, now } = useRoom()
  const action = useAction()
  const expired = now >= Date.parse(room.cutOffTime)
  return (
    <section className="panel stack">
      <h2>{room.me.isHost ? 'Hôm nay ăn gì?' : 'Đợi chủ phòng mở đơn'}</h2>
      <p className="muted">
        {room.me.isHost
          ? 'Mở đơn ngay khi đã chọn được quán, hoặc để cả nhóm cùng quyết định.'
          : 'Trong lúc chờ, bạn có thể quay món để gợi ý cho cả nhóm.'}
      </p>
      {room.me.isHost &&
        (expired ? (
          <Link className="button primary" href={base + '/settings'}>
            Cập nhật giờ chốt đơn
          </Link>
        ) : (
          <button
            className="button primary"
            disabled={action.busy}
            onClick={() =>
              action.run(async () => {
                await request(base + '/open', 'POST', {})
                refresh()
              })
            }
          >
            <Plus /> Mở đặt món
          </button>
        ))}
      <div className="row">
        <Link className="button soft grow" href={base + '/decision'}>
          <Dices /> Quay món
        </Link>
        {room.me.isHost && !expired && (
          <Link className="button soft grow" href={base + '/poll/new'}>
            <Vote /> Tạo bình chọn
          </Link>
        )}
      </div>
      <ErrorNote error={action.error} />
    </section>
  )
}

function RoomContent({ page }: { page: string }) {
  const { room, base } = useRoom()
  const { state, me } = room
  if (state === 'CANCELLED')
    return (
      <div className="panel stack">
        <h2>Phòng đã hủy</h2>
        <Link className="button" href="/">
          Về trang chủ
        </Link>
      </div>
    )
  if (state === 'CLOSED') return <Bill />
  if (me.isHost && page === 'payment-profile') return <PaymentProfile />
  if (state === 'SETTLING') {
    if (page === 'reconciliation' && me.isHost) return <Reconciliation />
    if (page === 'my-payment' && !me.isHost) return <PersonalPayment />
    return <Bill />
  }
  if (me.isHost && page === 'settings') return <Settings />
  if (state === 'LOCKED') {
    if (me.isHost && page === 'settlement') return <Settlement />
    return me.isHost ? <OrderSummary /> : <Board />
  }
  if (page === 'decision') return <Decision />
  if (state === 'DECIDING') return <PollView />
  if (state === 'DRAFT') {
    if (me.isHost && page === 'poll/new') return <PollForm />
    return <Draft />
  }
  if (me.isHost && page === 'summary') return <OrderSummary />
  return (
    <div className="stack">
      <Board />
      <div className="row">
        {me.isHost && (
          <Link className="button outline" href={base + '/summary'}>
            <ListChecks /> Xem tổng hợp
          </Link>
        )}
        <Link className="button outline" href={base + '/decision'}>
          <Dices /> Quay món
        </Link>
      </div>
    </div>
  )
}

export function RoomPage({ roomId, page }: { roomId: string; page: string }) {
  const base = '/rooms/' + roomId
  const { live, revision, refresh, reminder, dismiss } = useRealtime(roomId)
  const resource = useResource<Room>(base, revision)
  const room = resource.data
  const [tick, setTick] = useState(Date.now)
  const offset = useMemo(() => (room ? Date.parse(room.serverTime) - Date.now() : 0), [room])
  const now = tick + offset
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!room)
    return (
      <div className="container-small stack">
        <Back />
        <Pending {...resource} />
      </div>
    )
  const nameOf = (id: string) => room.participants.find((p) => p.id === id)?.displayName ?? 'Thành viên'
  const timed = ['DRAFT', 'DECIDING', 'ORDERING'].includes(room.state)
  const remaining = Date.parse(room.cutOffTime) - now
  return (
    <RoomContext.Provider value={{ base, room, revision, now, refresh, nameOf }}>
      <div className="container-wide stack room-page">
        <div className="spread">
          {page ? <Back href={base}>Về phòng</Back> : <Back />}
          <small className={'live' + (live ? ' connected' : '')}>{live ? 'Trực tuyến' : 'Đang đồng bộ'}</small>
        </div>
        <div className="room-title spread">
          <div>
            <div className="kicker">{statusLabel[room.state]}</div>
            <h1>{room.name}</h1>
            {(room.restaurantName || room.chosenDish) && (
              <div className="row mt-2">
                <strong>{room.restaurantName ?? room.chosenDish}</strong>
                <MenuLink href={room.restaurantLink} />
              </div>
            )}
            {timed && room.rolledDish && room.chosenDish !== room.rolledDish.name && page !== 'decision' && (
              <p role="status" className="muted mt-2">
                Nhóm vừa quay được món {room.rolledDish.name}.
              </p>
            )}
          </div>
          {timed && (
            <div className="timer">
              <span>
                <Clock3 size={16} /> Chốt lúc {localDate(room.cutOffTime)}
              </span>
              <strong>{remaining > 0 ? countdown(remaining) : 'Đã hết giờ'}</strong>
            </div>
          )}
        </div>
        {reminder && room.state === 'SETTLING' && (
          <div role="status" className="spread highlight">
            <Link className="row" href={base + '/my-payment'}>
              <Bell /> Bạn còn {money(reminder)} chưa thanh toán. Xem ngay
            </Link>
            <button className="icon-button" aria-label="Đóng thông báo" onClick={dismiss}>
              <X />
            </button>
          </div>
        )}
        <div className="room-grid">
          <div className="min-w-0">
            <RoomContent page={page} />
          </div>
          <RoomSide />
        </div>
      </div>
    </RoomContext.Provider>
  )
}
