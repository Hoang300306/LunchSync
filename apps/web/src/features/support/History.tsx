import { useState, type FormEvent } from 'react'
import { ChevronRight, Heart, Plus, Trash2 } from 'lucide-react'
import type { Favorite, Me, RoomSummary } from '@lunchsync/contracts'
import { request, useAction, useResource } from '../../shared/api/client'
import { Dialog, ErrorNote, MenuLink, Pending, localDate, money } from '../../shared/ui/controls'
import { Back, Link } from '../../shared/ui/navigation'

function Favorites() {
  const list = useResource<Favorite[]>('/me/favorites')
  const [adding, setAdding] = useState(false)
  const { run, busy, error } = useAction()
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      await request('/me/favorites', 'POST', {
        name: form.get('name'),
        deepLink: form.get('deepLink') || undefined,
      })
      list.refresh()
      setAdding(false)
    })
  }
  return (
    <section className="panel stack">
      <div className="spread">
        <h2>Quán yêu thích</h2>
        <button className="button soft" onClick={() => setAdding(true)}>
          <Plus /> Thêm quán
        </button>
      </div>
      {!list.data && <Pending {...list} />}
      {!list.data?.length && <p className="muted">Lưu quán để dùng lại trong lần bình chọn tới.</p>}
      {list.data?.map((f) => (
        <div className="line" key={f.id}>
          <Heart size={21} />
          <div className="grow">
            <h3>{f.name}</h3>
            <MenuLink href={f.deepLink} />
          </div>
          <button
            className="icon-button"
            aria-label={'Bỏ lưu ' + f.name}
            disabled={busy}
            onClick={() =>
              run(async () => {
                await request('/me/favorites/' + f.id, 'DELETE')
                list.refresh()
              })
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
      {adding ? (
        <Dialog title="Thêm quán yêu thích" close={() => setAdding(false)}>
          <form className="stack" onSubmit={submit}>
            <label>
              Tên quán
              <input required name="name" maxLength={150} />
            </label>
            <label>
              Link thực đơn (tùy chọn)
              <input type="url" name="deepLink" pattern="https://.*" placeholder="https://…" maxLength={500} />
            </label>
            <ErrorNote error={error} />
            <button className="button" disabled={busy}>
              Lưu quán
            </button>
          </form>
        </Dialog>
      ) : (
        <ErrorNote error={error} />
      )}
    </section>
  )
}

export function HistoryPage() {
  const me = useResource<Me>('/me')
  const history = useResource<RoomSummary[]>(me.data?.guest ? '/me/history' : null)
  return (
    <div className="container-medium stack">
      <Back />
      <h1>Lịch sử của bạn</h1>
      {!me.data ? (
        <Pending {...me} />
      ) : !me.data.guest ? (
        <section className="panel stack">
          <h2>Chưa có lịch sử trên trình duyệt này</h2>
          <p>Tham gia hoặc tạo một phòng. Khi phòng đóng, bạn có thể xem lại hóa đơn ở đây.</p>
          <Link className="button primary" href="/">
            Về trang chủ
          </Link>
        </section>
      ) : (
        <>
          <section className="panel stack">
            <h2>Phòng đã đóng</h2>
            {!history.data ? (
              <Pending {...history} />
            ) : (
              !history.data.length && <p className="muted">Chưa có phòng đã đóng.</p>
            )}
            {history.data?.map((r) => (
              <Link className="line" href={'/rooms/' + r.id + '/bill'} key={r.id}>
                <div className="grow">
                  <h3>{r.name}</h3>
                  <small>
                    {r.restaurantName} {r.closedAt && localDate(r.closedAt)}
                  </small>
                </div>
                {r.amount && <strong>{money(r.amount)}</strong>}
                <ChevronRight />
              </Link>
            ))}
          </section>
          <Favorites />
        </>
      )}
    </div>
  )
}
