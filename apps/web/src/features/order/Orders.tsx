import { useState, type FormEvent } from 'react'
import { ArrowRight, Clock, LockKeyhole, Pencil, Plus, Trash2, Utensils } from 'lucide-react'
import type { ItemInput, OrderItem, OrderList, Summary } from '@lunchsync/contracts'
import { request, useAction, useResource } from '../../shared/api/client'
import { useRoom } from '../../shared/realtime/room'
import { CopyButton, CurrencyInput, Dialog, ErrorNote, Pending, money } from '../../shared/ui/controls'
import { Link, navigate } from '../../shared/ui/navigation'

function ItemForm({ item, close }: { item?: OrderItem; close: () => void }) {
  const { room, base, refresh, now } = useRoom()
  const { run, busy, error } = useAction()
  const [shared, setShared] = useState(!!item?.sharedIds.length)
  const [deleting, setDeleting] = useState(false)
  const expired = now >= Date.parse(room.cutOffTime) || room.state !== 'ORDERING'
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      const data: ItemInput = {
        name: String(form.get('name')).trim(),
        quantity: Number(form.get('quantity')),
        unitPrice: String(form.get('unitPrice')),
        note: String(form.get('note')).trim(),
        sharedIds: form.getAll('shared').map(String),
      }
      if (shared && !data.sharedIds.length) throw new Error('Chọn ít nhất một người cùng chia món.')
      if (item) await request('/items/' + item.id, 'PUT', data)
      else await request(base + '/items', 'POST', data)
      refresh()
      close()
    })
  }
  return (
    <Dialog title={deleting ? 'Xóa món này?' : item ? 'Sửa món' : 'Thêm món'} close={close}>
      {expired ? (
        <p>Đã chốt đơn, bạn không thể chỉnh sửa thêm.</p>
      ) : deleting && item ? (
        <>
          <p>
            {item.quantity} × {item.name} sẽ được bỏ khỏi đơn chung.
          </p>
          <button
            className="button danger"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await request('/items/' + item.id, 'DELETE')
                refresh()
                close()
              })
            }
          >
            Xác nhận xóa
          </button>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          <label>
            Tên món
            <input
              name="name"
              required
              pattern=".*\S.*"
              maxLength={150}
              placeholder="Cơm gà"
              defaultValue={item?.name}
            />
          </label>
          <div className="columns">
            <CurrencyInput label="Đơn giá" initial={item?.unitPrice} name="unitPrice" />
            <label>
              Số lượng
              <input type="number" name="quantity" required step={1} min={1} defaultValue={item?.quantity ?? 1} />
            </label>
          </div>
          <label>
            Ghi chú
            <input name="note" maxLength={255} placeholder="Ít cơm, không hành…" defaultValue={item?.note} />
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Chia món với
            mọi người
          </label>
          {shared && (
            <fieldset className="highlight stack compact">
              <legend className="sr-only">Người cùng chia</legend>
              {room.participants.map((p) => (
                <label className="checkbox" key={p.id}>
                  <input
                    type="checkbox"
                    value={p.id}
                    name="shared"
                    defaultChecked={item?.sharedIds.length ? item.sharedIds.includes(p.id) : p.id === room.me.id}
                  />
                  {p.displayName} {p.id === room.me.id && '(bạn)'}
                </label>
              ))}
            </fieldset>
          )}
          <button className="button primary" disabled={busy}>
            Lưu món
          </button>
          {item && (
            <button type="button" className="text-link danger" onClick={() => setDeleting(true)}>
              <Trash2 size={17} /> Xóa món
            </button>
          )}
        </form>
      )}
      <ErrorNote error={error} />
    </Dialog>
  )
}

export function Board() {
  const { room, base, now, revision, nameOf, refresh } = useRoom()
  const [editing, setEditing] = useState<OrderItem | 'new' | null>(null)
  const [confirm, setConfirm] = useState(false)
  const { busy, error, run } = useAction()
  const list = useResource<OrderList>(base + '/items', revision)
  if (!list.data) return <Pending {...list} />
  const { items, total, subtotals } = list.data
  const open = room.state === 'ORDERING' && now < Date.parse(room.cutOffTime)
  return (
    <section className="panel stack">
      <div className="spread">
        <h2>Bảng món</h2>
        {open && (
          <button className="button primary" onClick={() => setEditing('new')}>
            <Plus /> Thêm món
          </button>
        )}
      </div>
      {!items.length && (
        <div className="empty">
          <Utensils />
          <strong>Chưa có món nào</strong>
          {open && <p>Thêm món đầu tiên để bắt đầu gom đơn.</p>}
        </div>
      )}
      {items.map((item) => (
        <div className="line" key={item.id}>
          <div className="grow">
            <strong>
              {item.quantity} × {item.name}
            </strong>
            {item.note && <p>{item.note}</p>}
            <small>
              {nameOf(item.participantId)}
              {item.sharedIds.length > 0 && ' · Chia cho ' + item.sharedIds.map(nameOf).join(', ')}
            </small>
          </div>
          <strong>{money(BigInt(item.unitPrice) * BigInt(item.quantity))}</strong>
          {open && room.me.id === item.participantId && (
            <button className="icon-button" aria-label={'Sửa món ' + item.name} onClick={() => setEditing(item)}>
              <Pencil />
            </button>
          )}
        </div>
      ))}
      <div className="highlight stack compact">
        <div className="spread">
          <span>Phần của bạn</span>
          <strong>{money(subtotals[room.me.id] ?? '0')}</strong>
        </div>
        <div className="spread">
          <span>Tổng tiền món</span>
          <strong>{money(total)}</strong>
        </div>
      </div>
      {!!items.length && (
        <details>
          <summary>Tiền món từng người</summary>
          {room.participants.map((p) => (
            <div className="spread py-1" key={p.id}>
              <span>{p.displayName}</span>
              {money(subtotals[p.id] ?? '0')}
            </div>
          ))}
        </details>
      )}
      {!open && <p className="muted">Đơn đã chốt. Vui lòng chờ chủ phòng nhập hóa đơn.</p>}
      {open && room.me.isHost && (
        <button className="button outline" onClick={() => setConfirm(true)}>
          <LockKeyhole /> Chốt đơn
        </button>
      )}
      {editing && <ItemForm item={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />}
      {confirm && (
        <Dialog title="Chốt đơn ngay?" close={() => setConfirm(false)}>
          <p>Mọi người sẽ dừng thêm món. Bạn vẫn có thể mở lại trước khi nhập hóa đơn.</p>
          <ErrorNote error={error} />
          <button
            className="button primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await request(base + '/lock', 'POST', {})
                setConfirm(false)
                refresh()
                navigate(base)
              })
            }
          >
            Xác nhận chốt đơn
          </button>
        </Dialog>
      )}
    </section>
  )
}

export function OrderSummary() {
  const { room, base, revision } = useRoom()
  const list = useResource<OrderList>(base + '/items', revision)
  const summary = useResource<Summary>(list.data?.items.length ? base + '/summary' : null, revision)
  const locked = room.state === 'LOCKED'
  if (!list.data) return <Pending {...list} />
  const data = summary.data
  const copy =
    data &&
    [
      room.restaurantName ?? room.name,
      ...data.lines.map(
        (l) => l.quantity + ' × ' + l.name + (l.note ? ' · ' + l.note : '') + ' (' + l.owners.join(', ') + ')',
      ),
      'Tổng tiền món ' + money(data.total),
    ].join('\n')
  return (
    <section className="panel stack">
      <h2>{locked ? 'Đơn đã chốt' : 'Tổng hợp tạm tính'}</h2>
      {!list.data.items.length ? (
        <p>Chưa có món để tổng hợp.</p>
      ) : !data ? (
        <Pending {...summary} />
      ) : (
        <>
          {data.lines.map((l, index) => (
            <div key={index} className="line">
              <div className="grow">
                <strong>
                  {l.quantity} × {l.name}
                </strong>
                {l.note && <p>{l.note}</p>}
                <small>{l.owners.join(', ')}</small>
              </div>
              <strong>{money(l.total)}</strong>
            </div>
          ))}
          <div className="spread highlight">
            <span>{data.people} người</span>
            <strong>{money(data.total)}</strong>
          </div>
          {locked && copy && (
            <>
              <CopyButton value={copy} label="Sao chép đơn" />
              <p className="muted">
                Đặt đơn bên ngoài LunchSync. Khi đã có số tiền thực tế, hãy nhập hóa đơn để chia cho cả nhóm.
              </p>
              {BigInt(data.total) > 0 ? (
                <Link className="button primary" href={base + '/settlement'}>
                  Nhập hóa đơn <ArrowRight />
                </Link>
              ) : (
                <p>Hãy mở lại đơn và cập nhật giá món trước khi chia tiền.</p>
              )}
            </>
          )}
        </>
      )}
      {locked && (
        <Link className="button outline" href={base + '/settings'}>
          <Clock /> Mở lại đơn
        </Link>
      )}
    </section>
  )
}
