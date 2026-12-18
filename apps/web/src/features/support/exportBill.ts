import type { Breakdown, OrderList, Room } from '@lunchsync/contracts'
import { request } from '../../shared/api/client'
import { money } from '../../shared/ui/controls'

// Draw only the common breakdown. No QR, account, receipt or payment history.
export async function exportBill(room: Room) {
  const base = '/rooms/' + room.id
  const [bill, { items }] = await Promise.all([
    request<Breakdown>(base + '/bill-export'),
    request<OrderList>(base + '/items'),
  ])
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xuất ảnh.')
  const rows: [string, string][] = [
    [room.restaurantName || room.name, ''],
    ...items.map((i): [string, string] => [
      i.quantity + ' × ' + i.name,
      money(BigInt(i.unitPrice) * BigInt(i.quantity)),
    ]),
    ['Tiền món thực tế', money(bill.tFood)],
    ['Phí giao hàng', money(bill.fShip)],
    ['Giảm giá', '−' + money(bill.vApp)],
    ['Tổng hóa đơn', money(bill.receiptTotal)],
    ...bill.shares.map((share): [string, string] => [
      room.participants.find((p) => p.id === share.participantId)?.displayName || 'Thành viên',
      money(share.amountDue),
    ]),
    ['Chênh lệch làm tròn', money(bill.rHost)],
    ['Phần thực tế chủ phòng', money(bill.hostCost)],
  ]
  canvas.width = 1080
  canvas.height = 180 + rows.length * 74
  ctx.fillStyle = '#fffdf5'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#13533e'
  ctx.font = '700 45px "Be Vietnam Pro", sans-serif'
  ctx.fillText('LunchSync', 48, 85)
  rows.forEach(([label, value], i) => {
    const y = 165 + i * 74
    ctx.fillStyle = '#172b25'
    ctx.font = '500 30px "Be Vietnam Pro", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(label, 48, y, 560)
    ctx.textAlign = 'right'
    ctx.fillText(value, 1032, y, 390)
    ctx.fillStyle = '#dcded8'
    ctx.fillRect(48, y + 22, 984, 1)
  })
  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  if (link.href === 'data:,') throw new Error('Hóa đơn quá dài để xuất ảnh.')
  link.download = 'LunchSync-' + room.id + '.png'
  link.click()
}
