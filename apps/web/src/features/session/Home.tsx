import { useState, type FormEvent } from 'react'
import { ArrowRight, ChevronRight, Clock3, CookingPot, Hash, Plus, QrCode, UsersRound } from 'lucide-react'
import { defaultPolicy, type Me, type Policy, type Room, type RoomState } from '@lunchsync/contracts'
import { request, useAction, useResource } from '../../shared/api/client'
import { ErrorNote, localDate, localInput } from '../../shared/ui/controls'
import { Back, Link, navigate } from '../../shared/ui/navigation'

export const statusLabel: Record<RoomState, string> = {
  DRAFT: 'Chờ mở đơn',
  DECIDING: 'Đang chọn quán',
  ORDERING: 'Đang nhận món',
  LOCKED: 'Đã chốt đơn',
  SETTLING: 'Đang thu tiền',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã hủy',
}

const steps = [
  { icon: UsersRound, label: 'Rủ cả nhóm', text: 'Gửi mã phòng hoặc đường dẫn mời.' },
  { icon: CookingPot, label: 'Cùng chọn món', text: 'Bình chọn quán, mỗi người tự ghi món.' },
  { icon: QrCode, label: 'Chia hóa đơn', text: 'Chia phí, trừ ưu đãi và trả bằng VietQR.' },
]

export function Steps() {
  return (
    <ol className="steps">
      {steps.map(({ icon: Icon, label, text }) => (
        <li key={label}>
          <span className="step-icon">
            <Icon aria-hidden="true" />
          </span>
          <div>
            <h3>{label}</h3>
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

export function Home() {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const me = useResource<Me>('/me')
  function join(e: FormEvent) {
    e.preventDefault()
    const code = pin.trim().toUpperCase()
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setError('Mã phòng gồm 6 chữ cái hoặc chữ số.')
      return
    }
    navigate('/join/' + code)
  }
  return (
    <div className="container-wide">
      <section className="hero">
        <div className="hero-main">
          <div className="eyebrow">
            <span /> Đặt món theo nhóm
          </div>
          <h1>
            Ăn trưa chung,
            <br />
            <em>chia tiền gọn.</em>
          </h1>
          <p className="intro">Gom đơn và chia tiền cho cả nhóm trong một phòng. Không cần tạo tài khoản.</p>
          <div className="entry">
            <Link href="/rooms/new" className="button primary">
              <Plus /> Tạo phòng mới
            </Link>
            <div className="separator">hoặc tham gia bằng mã</div>
            <form onSubmit={join} className="join-line">
              <Hash aria-hidden="true" />
              <input
                aria-label="Mã phòng"
                placeholder="Mã phòng 6 ký tự"
                autoComplete="off"
                spellCheck={false}
                value={pin}
                onChange={(e) => {
                  const pasted = /\/join\/([A-Za-z0-9]{6})(?:[/?#]|$)/i.exec(e.target.value)
                  setPin((pasted?.[1] ?? e.target.value).toUpperCase())
                  setError('')
                }}
              />
              <button className="button">
                Tham gia <ArrowRight />
              </button>
            </form>
            <ErrorNote error={error} />
          </div>
        </div>
        <img className="hero-art" width={640} height={570} alt="" src="/lunch.svg" />
      </section>
      <ErrorNote error={me.error} retry={me.refresh} />
      {!!me.data?.rooms.length && (
        <section className="stack section">
          <h2>Phòng của bạn</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {me.data.rooms.map((r) => (
              <Link key={r.id} href={'/rooms/' + r.id} className="panel spread action-panel">
                <div>
                  <div className="kicker">{statusLabel[r.state]}</div>
                  <h3>{r.name}</h3>
                  <p className="muted">
                    <Clock3 size={15} className="inline" /> {localDate(r.cutOffTime)}
                  </p>
                </div>
                <ChevronRight />
              </Link>
            ))}
          </div>
        </section>
      )}
      <Steps />
    </div>
  )
}

export function PolicyFields({ policy }: { policy: Policy }) {
  return (
    <fieldset className="stack">
      <div className="columns">
        {(
          [
            ['shippingMode', 'Cách chia phí giao hàng'],
            ['voucherMode', 'Cách chia giảm giá'],
          ] as const
        ).map(([name, label]) => (
          <label key={name}>
            {label}
            <select name={name} defaultValue={policy[name]}>
              <option value="EQUAL">Chia đều</option>
              <option value="PROPORTIONAL">Theo tiền món</option>
            </select>
          </label>
        ))}
      </div>
      <label className="checkbox">
        <input type="checkbox" name="roundingEnabled" defaultChecked={policy.roundingEnabled} />
        Làm tròn đến 1.000 ₫, chủ phòng nhận phần chênh lệch
      </label>
    </fieldset>
  )
}

export function getPolicy(form: FormData): Policy {
  return {
    shippingMode: form.get('shippingMode') === 'EQUAL' ? 'EQUAL' : 'PROPORTIONAL',
    voucherMode: form.get('voucherMode') === 'EQUAL' ? 'EQUAL' : 'PROPORTIONAL',
    roundingEnabled: form.has('roundingEnabled'),
    roundingUnit: 1000,
  }
}

export function RoomForm({ pin }: { pin?: string }) {
  const me = useResource<Me>('/me')
  const { busy, run, error } = useAction()
  const [nickname, setNickname] = useState<string>()
  const [cutoff] = useState(() => localInput(Date.now() + 31 * 60_000))
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      const displayName = String(form.get('displayName') ?? '').trim()
      const data = pin
        ? { pin, displayName }
        : {
            displayName,
            name: String(form.get('name')).trim(),
            cutOffTime: new Date(String(form.get('cutOffTime'))).toISOString(),
            policy: getPolicy(form),
          }
      const room = await request<Room>(pin ? '/rooms/join' : '/rooms', 'POST', data)
      navigate('/rooms/' + room.id, true)
    })
  }
  return (
    <div className="container-small stack">
      <Back />
      <h1>{pin ? 'Tham gia phòng' : 'Tạo phòng mới'}</h1>
      <form className="panel stack" onSubmit={submit}>
        {pin && (
          <div className="spread highlight">
            <span>Mã phòng</span>
            <strong className="pin">{pin}</strong>
          </div>
        )}
        <label>
          Tên hiển thị của bạn
          <input
            required
            pattern=".*\S.*"
            name="displayName"
            maxLength={50}
            placeholder="Ví dụ, Minh Anh"
            autoComplete="nickname"
            value={nickname ?? me.data?.guest?.displayName ?? ''}
            onChange={(e) => setNickname(e.target.value)}
          />
        </label>
        {!pin && (
          <>
            <label>
              Tên phòng
              <input required name="name" maxLength={100} pattern=".*\S.*" placeholder="Bữa trưa phòng thiết kế" />
            </label>
            <label>
              Thời gian chốt đơn
              <input name="cutOffTime" type="datetime-local" required defaultValue={cutoff} />
              <small>Phòng tự khóa khi đến giờ chốt.</small>
            </label>
            <details>
              <summary>Cách chia hóa đơn</summary>
              <PolicyFields policy={defaultPolicy} />
            </details>
          </>
        )}
        <ErrorNote error={error} />
        <button className="button primary" disabled={busy || (!me.data && !me.error && !nickname)}>
          {busy ? 'Đang xử lý…' : pin ? 'Vào phòng' : 'Tạo phòng'}
          <ArrowRight />
        </button>
      </form>
      <p className="muted">Hãy dùng lại trình duyệt này để quay lại phòng và xem lịch sử.</p>
    </div>
  )
}
