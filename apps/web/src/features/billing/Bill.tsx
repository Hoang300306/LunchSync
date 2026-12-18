import { useState, type FormEvent } from 'react'
import { Download, Landmark, ListChecks, QrCode } from 'lucide-react'
import type { Breakdown, OrderList, Policy, Receipt } from '@lunchsync/contracts'
import { request, useAction, useResource } from '../../shared/api/client'
import { useRoom } from '../../shared/realtime/room'
import { CurrencyInput, Dialog, ErrorNote, Pending, money } from '../../shared/ui/controls'
import { Link, navigate } from '../../shared/ui/navigation'
import { PolicyFields, getPolicy } from '../session/Home'
import { exportBill } from '../support/exportBill'

export function Settlement() {
  const { room, base, refresh } = useRoom()
  const items = useResource<OrderList>(base + '/items')
  const [receipt, setReceipt] = useState<(Receipt & { policy: Policy }) | null>(null)
  const { run, error, busy } = useAction()
  if (!items.data) return <Pending {...items} />
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setReceipt({
      tFood: String(form.get('tFood')),
      fShip: String(form.get('fShip')),
      vApp: String(form.get('vApp')),
      policy: getPolicy(form),
    })
  }
  const amount = receipt && BigInt(receipt.tFood) + BigInt(receipt.fShip) - BigInt(receipt.vApp)
  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>Nhập hóa đơn</h2>
      <p className="muted">Nhập số tiền thực tế. Tiền món tạm tính của nhóm là {money(items.data.total)}.</p>
      <CurrencyInput name="tFood" label="Tiền món trước giảm giá" initial={items.data.total} />
      <div className="columns">
        <CurrencyInput name="fShip" label="Phí giao hàng" required={false} />
        <CurrencyInput name="vApp" label="Giảm giá" required={false} />
      </div>
      <PolicyFields policy={room.policy} />
      <Link className="text-link" href={base + '/payment-profile'}>
        <Landmark /> Tài khoản nhận tiền
      </Link>
      <button className="button primary" disabled={busy}>
        Kiểm tra hóa đơn
      </button>
      {receipt && amount !== null && (
        <Dialog title="Xác nhận hóa đơn" close={() => setReceipt(null)}>
          {amount < 0n ? (
            <p role="alert">Giảm giá không thể lớn hơn tổng tiền món và phí giao hàng.</p>
          ) : (
            <>
              <div className="spread highlight">
                <span>Tổng thực trả</span>
                <strong>{money(amount)}</strong>
              </div>
              <p>
                Tiền món {money(receipt.tFood)} + phí giao {money(receipt.fShip)} − ưu đãi {money(receipt.vApp)}.
              </p>
              <p>Chủ phòng nhận phần chênh lệch do làm tròn. Bạn sẽ không thể sửa hóa đơn hoặc mở lại đơn.</p>
              <ErrorNote error={error} />
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await request(base + '/settlement', 'POST', receipt)
                    refresh()
                    navigate(base, true)
                  })
                }
              >
                Xác nhận chia tiền
              </button>
            </>
          )}
          <button className="button outline" type="button" disabled={busy} onClick={() => setReceipt(null)}>
            Sửa hóa đơn
          </button>
        </Dialog>
      )}
    </form>
  )
}

export function Bill() {
  const { room, base, nameOf } = useRoom()
  const bill = useResource<Breakdown>(base + '/breakdown')
  const action = useAction()
  if (!bill.data) return <Pending {...bill} />
  const b = bill.data
  const mine = b.shares.find((s) => s.participantId === room.me.id)
  const canPay = mine && BigInt(mine.amountDue) > 0n
  const surplus = BigInt(b.hostCost) < 0n
  const remainder = BigInt(b.rHost)
  return (
    <section className="panel stack">
      <div className="spread">
        <h2>Chia hóa đơn</h2>
        <strong className="amount">{money(b.receiptTotal)}</strong>
      </div>
      <p className="muted">
        Tiền món {money(b.tFood)} + phí giao {money(b.fShip)} − ưu đãi {money(b.vApp)}
      </p>
      {room.state === 'SETTLING' &&
        (room.me.isHost ? (
          <Link className="button primary" href={base + '/reconciliation'}>
            <ListChecks /> Đối soát thanh toán
          </Link>
        ) : (
          canPay && (
            <Link className="button primary" href={base + '/my-payment'}>
              <QrCode /> Khoản của tôi · {money(mine.amountDue)}
            </Link>
          )
        ))}
      <div className={'stack compact highlight' + (surplus ? ' warning' : '')}>
        <div className="spread">
          <strong>Phần thực tế của chủ phòng</strong>
          <strong className="amount">{money(b.hostCost)}</strong>
        </div>
        <p>
          Đã tính chênh lệch làm tròn{' '}
          <span className="whitespace-nowrap">
            {remainder > 0n ? '+' : ''}
            {money(remainder)}.
          </span>
        </p>
        {surplus && <strong>Chủ phòng sẽ thu dư {money(-BigInt(b.hostCost))} so với hóa đơn.</strong>}
      </div>
      <h3>Chi tiết từng người</h3>
      {b.shares.map((s) => (
        <details key={s.participantId}>
          <summary>
            {nameOf(s.participantId)} {s.participantId === room.me.id && '(bạn)'} · {money(s.amountDue)}
          </summary>
          <div className="stack compact">
            <div className="spread">
              <span>Tiền món đã quy đổi</span>
              {money(s.food)}
            </div>
            <div className="spread">
              <span>Phí giao hàng</span>
              {money(s.shipping)}
            </div>
            <div className="spread">
              <span>Giảm giá</span>−{money(s.voucher)}
            </div>
            <div className="spread">
              <span>Sau làm tròn</span>
              <strong>{money(s.amountDue)}</strong>
            </div>
            {room.participants.some((p) => p.id === s.participantId && p.isHost) && (
              <div className="spread">
                <span>Sau khi nhận chênh lệch</span>
                <strong>{money(b.hostCost)}</strong>
              </div>
            )}
          </div>
        </details>
      ))}
      <button className="button outline" disabled={action.busy} onClick={() => action.run(() => exportBill(room))}>
        <Download /> Tải ảnh hóa đơn
      </button>
      <ErrorNote error={action.error} />
    </section>
  )
}
