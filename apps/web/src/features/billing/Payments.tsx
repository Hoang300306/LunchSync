import { useState, type FormEvent } from 'react'
import { Check, FileImage, History, RefreshCw, X } from 'lucide-react'
import type { MyPayment, Payment, PaymentDetail, PaymentStatus, Profile } from '@lunchsync/contracts'
import { request, useAction, useResource } from '../../shared/api/client'
import { useRoom } from '../../shared/realtime/room'
import { CopyButton, Dialog, ErrorNote, Pending, localDate, money } from '../../shared/ui/controls'
import { navigate } from '../../shared/ui/navigation'

const labels: Record<PaymentStatus, string> = {
  UNPAID: 'Chưa trả',
  REPORTED_PAID: 'Chờ xác nhận',
  RECONCILED: 'Đã nhận',
  DISPUTED: 'Cần kiểm tra lại',
}

export function PaymentProfile() {
  const { room, base, refresh } = useRoom()
  const path = '/me/payment-profile?roomId=' + room.id
  const { busy, run, error } = useAction()
  const profile = useResource<Profile | null>(path)
  if (profile.data === undefined) return <Pending {...profile} />
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      await request(path, 'PUT', Object.fromEntries(form))
      refresh()
      navigate(base)
    })
  }
  return (
    <form className="panel stack" onSubmit={save}>
      <h2>Tài khoản nhận tiền</h2>
      <p className="muted">
        Dùng để tạo VietQR cho các phòng bạn quản lý. Chỉ nhập thông tin nhận tiền, không nhập mật khẩu hoặc mã
        OTP.
      </p>
      <label>
        Mã BIN ngân hàng
        <input
          required
          pattern="[0-9]{6}"
          inputMode="numeric"
          name="bankBin"
          maxLength={6}
          defaultValue={profile.data?.bankBin}
          placeholder="6 chữ số"
        />
      </label>
      <label>
        Số tài khoản
        <input
          required
          pattern="[0-9]{1,19}"
          inputMode="numeric"
          name="accountNumber"
          maxLength={19}
          placeholder={profile.data?.accountNumber ?? 'Số tài khoản nhận tiền'}
          autoComplete="off"
        />
        {profile.data && (
          <small>Tài khoản hiện tại {profile.data.accountNumber}. Nhập lại số đầy đủ để cập nhật.</small>
        )}
      </label>
      <label>
        Tên chủ tài khoản
        <input required name="accountName" maxLength={100} defaultValue={profile.data?.accountName} />
      </label>
      <ErrorNote error={error} />
      <button className="button primary" disabled={busy}>
        Lưu tài khoản
      </button>
    </form>
  )
}

function ReceiptLink({ paymentId, receiptId }: { paymentId: string; receiptId: string | null }) {
  if (!receiptId) return null
  return (
    <a
      className="text-link"
      href={'/api/payments/' + paymentId + '/receipts/' + receiptId}
      target="_blank"
      rel="noreferrer"
    >
      <FileImage size={17} /> Xem biên lai
    </a>
  )
}

function PaymentHistory({ id }: { id: string }) {
  const { revision } = useRoom()
  const [opened, setOpened] = useState(false)
  const details = useResource<PaymentDetail>(opened ? '/payments/' + id : null, revision)
  return (
    <>
      <button className="text-link" type="button" onClick={() => setOpened(true)}>
        <History size={16} /> Lịch sử chuyển tiền
      </button>
      {opened && (
        <Dialog title="Lịch sử chuyển tiền" close={() => setOpened(false)}>
          {!details.data ? <Pending {...details} /> : !details.data.history.length && <p>Chưa có thay đổi.</p>}
          {details.data?.history.map((row, i) => (
            <div className="line" key={i}>
              <div className="grow">
                <strong>{labels[row.toStatus]}</strong>
                <p>{localDate(row.changedAt)}</p>
                {row.reason && <p>{row.reason}</p>}
              </div>
              <ReceiptLink paymentId={id} receiptId={row.receiptId} />
            </div>
          ))}
        </Dialog>
      )}
    </>
  )
}

function ReportForm({ payment }: { payment: Payment }) {
  const { refresh } = useRoom()
  const { run, busy, error } = useAction()
  function report(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const file = form.get('receipt')
    void run(async () => {
      const attached = file instanceof File && !!file.name
      if (
        attached &&
        (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
          file.size > 5 * 1024 * 1024 ||
          file.size === 0)
      ) {
        throw new Error('Chọn biên lai JPEG, PNG hoặc WebP tối đa 5 MB.')
      }
      await request('/payments/' + payment.id + '/report', 'POST', attached ? form : {})
      refresh()
    })
  }
  return (
    <form className="stack" onSubmit={report}>
      <label>
        Biên lai chuyển tiền (tùy chọn)
        <input type="file" accept="image/jpeg,image/png,image/webp" name="receipt" />
        <small>JPEG, PNG hoặc WebP, tối đa 5 MB. Chỉ bạn và chủ phòng xem được.</small>
      </label>
      <ErrorNote error={error} />
      <button className="button primary" disabled={busy}>
        <Check /> Tôi đã chuyển khoản
      </button>
    </form>
  )
}

export function PersonalPayment() {
  const { base, revision } = useRoom()
  const resource = useResource<MyPayment>(base + '/my-payment', revision)
  if (!resource.data) return <Pending {...resource} />
  const { payment, qr, profile } = resource.data
  if (!payment) return <div className="panel">Bạn không có khoản cần thanh toán.</div>
  const pending = payment.status === 'UNPAID' || payment.status === 'DISPUTED'
  return (
    <section className="panel stack">
      <div className="spread">
        <h2>Khoản của tôi</h2>
        <span className="tag">{labels[payment.status]}</span>
      </div>
      <strong className="amount">{money(payment.amountDue)}</strong>
      {payment.status === 'DISPUTED' && (
        <div className="highlight warning">
          <strong>Chủ phòng chưa xác nhận được khoản tiền</strong>
          <p>{payment.rejectReason}</p>
          <p>Hãy kiểm tra giao dịch trước khi báo lại để tránh chuyển hai lần.</p>
        </div>
      )}
      {pending && (
        <>
          {profile ? (
            <>
              {qr ? (
                <img className="qr" src={qr.image} alt="VietQR chuyển tiền đúng số tiền và nội dung" />
              ) : (
                <p className="muted">
                  Chưa tạo được mã QR. Bạn có thể chuyển khoản thủ công theo thông tin bên dưới.
                </p>
              )}
              <div className="highlight stack compact">
                <div className="spread">
                  <span>Chủ tài khoản</span>
                  <strong>{profile.accountName}</strong>
                </div>
                <div className="spread">
                  <span>BIN ngân hàng</span>
                  <strong>{profile.bankBin}</strong>
                </div>
                <div className="spread">
                  <span>Số tài khoản</span>
                  <strong>{profile.accountNumber}</strong>
                </div>
                <CopyButton value={profile.accountNumber} label="Sao chép số tài khoản" className="text-link" />
              </div>
            </>
          ) : (
            <div className="highlight stack">
              <p>Đang chờ chủ phòng bổ sung tài khoản nhận tiền.</p>
              <button className="text-link" onClick={resource.refresh}>
                <RefreshCw size={16} /> Kiểm tra lại
              </button>
            </div>
          )}
          <div className="spread">
            <span>Nội dung chuyển khoản</span>
            <strong>{payment.transferRef}</strong>
          </div>
          <CopyButton value={payment.transferRef} label="Sao chép nội dung" />
          <ReportForm payment={payment} />
        </>
      )}
      {payment.status === 'REPORTED_PAID' && <p>Đã báo cho chủ phòng. Bạn có thể theo dõi kết quả tại đây.</p>}
      <ReceiptLink paymentId={payment.id} receiptId={payment.receiptId} />
      <PaymentHistory id={payment.id} />
    </section>
  )
}

type Confirmation = { kind: 'close' } | { kind: 'reject' | 'confirm'; payment: Payment }

export function Reconciliation() {
  const { revision, base, refresh, nameOf } = useRoom()
  const payments = useResource<Payment[]>(base + '/payments', revision)
  const [confirm, setConfirm] = useState<Confirmation | null>(null)
  const { busy, run, error } = useAction()
  if (!payments.data) return <Pending {...payments} />
  const outstanding = payments.data.filter((p) => p.status !== 'RECONCILED' && !p.isWaived)
  const missing = outstanding.reduce((sum, p) => sum + BigInt(p.amountDue), 0n)
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!confirm) return
    const form = new FormData(e.currentTarget)
    void run(async () => {
      if (confirm.kind === 'close') {
        await request(base + '/close', 'POST', { waive: true })
        navigate(base, true)
      } else {
        const data = confirm.kind === 'reject' ? { reason: String(form.get('reason')).trim() } : {}
        await request('/payments/' + confirm.payment.id + '/' + confirm.kind, 'POST', data)
      }
      setConfirm(null)
      refresh()
    })
  }
  return (
    <section className="panel stack">
      <div className="spread">
        <h2>Đối soát thanh toán</h2>
        <span className="tag">{outstanding.length} khoản còn lại</span>
      </div>
      {payments.data.map((p) => (
        <div key={p.id} className="stack compact payment-row">
          <div className="spread">
            <strong>
              {nameOf(p.participantId)} · {money(p.amountDue)}
            </strong>
            <small className="tag">{labels[p.status]}</small>
          </div>
          <span className="muted">
            {p.transferRef}
            {p.reportedAt && ' · ' + localDate(p.reportedAt)}
          </span>
          <div className="row">
            <ReceiptLink paymentId={p.id} receiptId={p.receiptId} />
            <PaymentHistory id={p.id} />
          </div>
          {p.status === 'REPORTED_PAID' && (
            <div className="row">
              <button className="button soft" onClick={() => setConfirm({ kind: 'confirm', payment: p })}>
                <Check /> Xác nhận
              </button>
              <button className="button danger" onClick={() => setConfirm({ kind: 'reject', payment: p })}>
                <X /> Từ chối
              </button>
            </div>
          )}
        </div>
      ))}
      <button className="button outline" onClick={() => setConfirm({ kind: 'close' })}>
        Đóng phòng
      </button>
      {confirm && (
        <Dialog
          title={
            confirm.kind === 'close'
              ? 'Đóng phòng sớm?'
              : confirm.kind === 'reject'
                ? 'Từ chối xác nhận'
                : 'Tiền đã vào tài khoản?'
          }
          close={() => setConfirm(null)}
        >
          <form className="stack" onSubmit={apply}>
            {confirm.kind === 'close' ? (
              <>
                <p>Đóng phòng sẽ miễn {money(missing)} chưa đối soát. Bạn không thể mở lại.</p>
                {outstanding.map((p) => (
                  <div className="spread" key={p.id}>
                    <span>{nameOf(p.participantId)}</span>
                    {money(p.amountDue)}
                  </div>
                ))}
              </>
            ) : (
              <>
                <p>
                  {nameOf(confirm.payment.participantId)} · {money(confirm.payment.amountDue)} ·{' '}
                  {confirm.payment.transferRef}
                </p>
                {confirm.kind === 'reject' && (
                  <label>
                    Lý do từ chối
                    <input required name="reason" pattern=".*\S.*" maxLength={255} />
                  </label>
                )}
              </>
            )}
            <ErrorNote error={error} />
            <button className={'button ' + (confirm.kind === 'confirm' ? 'primary' : 'danger')} disabled={busy}>
              {confirm.kind === 'close'
                ? 'Miễn khoản còn lại và đóng'
                : confirm.kind === 'reject'
                  ? 'Gửi lý do'
                  : 'Xác nhận đã nhận tiền'}
            </button>
          </form>
        </Dialog>
      )}
    </section>
  )
}
