import { useEffect, useState } from 'react'
import { CircleHelp, History } from 'lucide-react'
import { Home, RoomForm, Steps } from '../features/session/Home'
import { HistoryPage } from '../features/support/History'
import { Link, usePath } from '../shared/ui/navigation'
import { Dialog } from '../shared/ui/controls'
import { RoomPage } from './RoomPage'

function Header({ path }: { path: string }) {
  const [help, setHelp] = useState(false)
  return (
    <header className="site-header">
      <div className="container-wide spread">
        <Link href="/" className="brand">
          <img width={43} height={43} alt="" src="/bowl.svg" />
          LunchSync
        </Link>
        <nav className="row" aria-label="Chính">
          <button className="nav-item" onClick={() => setHelp(true)} aria-label="Cách dùng">
            <CircleHelp />
            <span className="hidden sm:inline">Cách dùng</span>
          </button>
          <Link href="/history" className="nav-item" aria-current={path === '/history' ? 'page' : undefined}>
            <History />
            Lịch sử
          </Link>
        </nav>
      </div>
      {help && (
        <Dialog title="Đặt bữa trưa với LunchSync" close={() => setHelp(false)}>
          <Steps />
          <p className="muted">
            Người tạo phòng đặt và thanh toán cho quán bên ngoài ứng dụng. LunchSync hỗ trợ tính tiền và ghi nhận
            xác nhận từ hai bên.
          </p>
          <p className="muted">Dùng lại cùng trình duyệt để giữ quyền quản lý và xem lịch sử của bạn.</p>
          <button className="button" onClick={() => setHelp(false)}>
            Đã hiểu
          </button>
        </Dialog>
      )}
    </header>
  )
}

export function App() {
  const path = usePath()
  const join = /^\/join\/([a-z0-9]{6})\/?$/i.exec(path)
  const room = /^\/rooms\/([\da-f-]{36})(?:\/(.*?))?\/?$/i.exec(path)
  useEffect(() => {
    document.title = 'LunchSync · Đặt món cùng nhau'
  }, [path])
  return (
    <>
      <Header path={path} />
      <main>
        {path === '/' ? (
          <Home />
        ) : path === '/rooms/new' ? (
          <RoomForm key="create" />
        ) : join ? (
          <RoomForm key={path} pin={join[1]!.toUpperCase()} />
        ) : room ? (
          <RoomPage key={room[1]} roomId={room[1]!} page={room[2] || ''} />
        ) : path === '/history' ? (
          <HistoryPage />
        ) : (
          <div className="container-small stack">
            <h1>Không tìm thấy trang</h1>
            <p>Kiểm tra lại đường dẫn hoặc nhập mã phòng tại trang chủ.</p>
            <Link className="button" href="/">
              Về trang chủ
            </Link>
          </div>
        )}
      </main>
    </>
  )
}
