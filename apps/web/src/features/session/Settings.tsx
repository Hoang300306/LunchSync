import { useState, type FormEvent } from 'react'
import { request, useAction } from '../../shared/api/client'
import { useRoom } from '../../shared/realtime/room'
import { Dialog, ErrorNote, localInput } from '../../shared/ui/controls'
import { navigate } from '../../shared/ui/navigation'
import { getPolicy, PolicyFields } from './Home'

export function Settings() {
  const { room, base, refresh, now } = useRoom()
  const [confirm, setConfirm] = useState(false)
  const { run, error, busy } = useAction()
  const locked = room.state === 'LOCKED'
  const [initTime] = useState(() =>
    locked || Date.parse(room.cutOffTime) < now ? now + 31 * 60_000 : room.cutOffTime,
  )
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      const cutOffTime = new Date(String(form.get('cutOffTime'))).toISOString()
      if (locked) await request(base + '/reopen', 'POST', { cutOffTime })
      else await request(base + '/cutoff', 'PATCH', { cutOffTime })
      refresh()
      navigate(base)
    })
  }
  return (
    <section className="panel stack">
      <h2>{locked ? 'Mở lại phòng' : 'Cài đặt phòng'}</h2>
      <form className="stack" onSubmit={submit}>
        <label>
          Thời gian chốt đơn mới
          <input required type="datetime-local" name="cutOffTime" defaultValue={localInput(initTime)} />
        </label>
        <button className="button" disabled={busy}>
          {locked ? 'Mở lại đơn' : 'Lưu thời gian'}
        </button>
      </form>
      <hr />
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const policy = getPolicy(new FormData(e.currentTarget))
          void run(async () => {
            await request(base + '/split-policy', 'PATCH', policy)
            refresh()
            navigate(base)
          })
        }}
      >
        <h3>Cách chia hóa đơn</h3>
        <PolicyFields policy={room.policy} />
        <button className="button soft" disabled={busy}>
          Lưu cách chia
        </button>
      </form>
      {!confirm && <ErrorNote error={error} />}
      <button className="button danger" disabled={busy} onClick={() => setConfirm(true)}>
        Hủy phòng
      </button>
      {confirm && (
        <Dialog title="Hủy phòng này?" close={() => setConfirm(false)}>
          <p>Mọi người sẽ dừng đặt món. Mã phòng hết hiệu lực và bạn không thể mở lại.</p>
          <ErrorNote error={error} />
          <button
            className="button danger"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await request(base + '/cancel', 'POST', {})
                refresh()
                setConfirm(false)
                navigate(base, true)
              })
            }
          >
            Xác nhận hủy phòng
          </button>
        </Dialog>
      )}
    </section>
  )
}
