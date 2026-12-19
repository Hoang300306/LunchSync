import type { Breakdown, OrderItem, OrderList, Room } from '@lunchsync/contracts'
import { request } from '../../shared/api/client'

// Artboard values from the bill design: 720 px wide, 48 px page padding, 28 px between sections.
const WIDTH = 720
const PAD = 48
const INNER = WIDTH - PAD * 2
const GAP = 28
const FAMILY = '"Be Vietnam Pro", system-ui, sans-serif'

const C = {
  paper: '#FBF8EF',
  ink: '#17251F',
  brand: '#14573F',
  muted: '#5B6B63',
  card: '#FFFFFF',
  line: '#E9E4D6',
  tint: '#E3F0E9',
  heroLabel: '#D6E8DF',
  hostInk: '#0E3F2E',
}

const numbers = new Intl.NumberFormat('vi-VN')
const dong = (value: bigint) => numbers.format(value) + ' đ'
const unsigned = (value: bigint) => dong(value < 0n ? -value : value)
const signed = (value: bigint) => (value === 0n ? dong(value) : (value > 0n ? '+ ' : '− ') + unsigned(value))

// Every text block uses the design's normal line height, measured in em.
const lineHeight = (size: number, ratio = 1.5) => size * ratio
const baselineOf = (top: number, size: number, ratio = 1.5) => top + lineHeight(size, ratio) * 0.75

interface Label {
  text: string
  x: number
  y: number
  size: number
  weight: number
  color: string
  align?: CanvasTextAlign
  maxWidth?: number
  tracking?: number
}

type Op =
  | { kind: 'logo'; x: number; y: number; size: number }
  | { kind: 'box'; x: number; y: number; w: number; h: number; r: number; fill: string; stroke?: string }
  | { kind: 'rule'; x: number; y: number; w: number }
  | { kind: 'label'; label: Label }

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number, tracking = 0) {
  ctx.font = `${weight} ${size}px ${FAMILY}`
  const styled = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in styled) styled.letterSpacing = tracking ? `${tracking}px` : '0px'
}

function textWidth(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, tracking = 0) {
  setFont(ctx, weight, size, tracking)
  return ctx.measureText(text).width
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (maxWidth <= 0 || ctx.measureText(text).width <= maxWidth) return text
  let low = 0
  let high = text.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) low = mid
    else high = mid - 1
  }
  return text.slice(0, low).trimEnd() + '…'
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

async function loadFonts() {
  const sample = 'Ếầệỹđ₫'
  try {
    await Promise.all(
      [400, 500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 20px "Be Vietnam Pro"`, sample)),
    )
    await document.fonts.ready
  } catch {
    // Fall back to the system font; the bill can still be exported.
  }
}

function loadLogo() {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = '/bowl.svg'
  })
}

function sectionLabel(ctx: CanvasRenderingContext2D, ops: Op[], y: number, text: string) {
  setFont(ctx, 700, 13, 1.04)
  ops.push({
    kind: 'label',
    label: {
      text: text.toLocaleUpperCase('vi'),
      x: PAD,
      y: baselineOf(y, 13),
      size: 13,
      weight: 700,
      color: C.muted,
      tracking: 1.04,
    },
  })
  return y + lineHeight(13) + 10
}

// Lay the bill out as a flow of drawing ops so measuring and painting never disagree.
function plan(ctx: CanvasRenderingContext2D, ops: Op[], room: Room, items: OrderItem[], bill: Breakdown) {
  let y = PAD

  // Header: logo and wordmark on the left, room and restaurant on the right.
  const headerH = lineHeight(28)
  const logoSize = 36
  ops.push({ kind: 'logo', x: PAD, y: y + (headerH - logoSize) / 2, size: logoSize })
  const wordmarkX = PAD + logoSize + 10
  ops.push({
    kind: 'label',
    label: {
      text: 'LunchSync',
      x: wordmarkX,
      y: baselineOf(y, 28),
      size: 28,
      weight: 800,
      color: C.brand,
      tracking: -0.28,
    },
  })
  const heading =
    room.restaurantName && room.restaurantName !== room.name ? room.name + ' · ' + room.restaurantName : room.name
  const wordmarkW = textWidth(ctx, 'LunchSync', 800, 28, -0.28)
  ops.push({
    kind: 'label',
    label: {
      text: heading,
      x: WIDTH - PAD,
      y: baselineOf(y, 28),
      size: 16,
      weight: 600,
      color: C.muted,
      align: 'right',
      maxWidth: INNER - logoSize - 10 - wordmarkW - 24,
    },
  })
  y += headerH + GAP

  // Total card.
  const heroH = 30 + lineHeight(52, 1) + 30
  const heroBaseline = y + 30 + lineHeight(52, 1) - 7
  ops.push({ kind: 'box', x: PAD, y, w: INNER, h: heroH, r: 20, fill: C.brand })
  ops.push({
    kind: 'label',
    label: { text: 'Tổng hóa đơn', x: PAD + 32, y: heroBaseline, size: 16, weight: 500, color: C.heroLabel },
  })
  const totalText = numbers.format(BigInt(bill.receiptTotal))
  const unitW = textWidth(ctx, ' đ', 600, 28)
  ops.push({
    kind: 'label',
    label: {
      text: totalText,
      x: WIDTH - PAD - 32 - unitW,
      y: heroBaseline,
      size: 52,
      weight: 800,
      color: C.paper,
      align: 'right',
    },
  })
  ops.push({
    kind: 'label',
    label: { text: ' đ', x: WIDTH - PAD - 32, y: heroBaseline, size: 28, weight: 600, color: C.paper, align: 'right' },
  })
  y += heroH + GAP

  // Ordered items.
  if (items.length) {
    const cardTop = sectionLabel(ctx, ops, y, 'Món đã đặt')
    const rowH = 16 + lineHeight(18) + 2 + lineHeight(14) + 16
    const cardH = 4 + items.length * rowH + (items.length - 1) + 4
    ops.push({ kind: 'box', x: PAD, y: cardTop, w: INNER, h: cardH, r: 16, fill: C.card, stroke: C.line })
    items.forEach((item, index) => {
      const top = cardTop + 4 + index * (rowH + 1)
      const contentTop = top + 16
      const contentH = lineHeight(18) + 2 + lineHeight(14)
      const badgeH = 4 + lineHeight(14) + 4
      const badgeText = item.quantity + '×'
      const badgeW = textWidth(ctx, badgeText, 700, 14) + 20
      const badgeX = PAD + 28
      const badgeTop = contentTop + (contentH - badgeH) / 2
      ops.push({ kind: 'box', x: badgeX, y: badgeTop, w: badgeW, h: badgeH, r: 8, fill: C.tint })
      ops.push({
        kind: 'label',
        label: {
          text: badgeText,
          x: badgeX + badgeW / 2,
          y: badgeTop + 4 + lineHeight(14) * 0.75,
          size: 14,
          weight: 700,
          color: C.brand,
          align: 'center',
        },
      })
      const amount = dong(BigInt(item.unitPrice) * BigInt(item.quantity))
      const amountW = textWidth(ctx, amount, 600, 18)
      const nameX = badgeX + badgeW + 14
      const maxTextW = WIDTH - PAD - 28 - amountW - 16 - nameX
      ops.push({
        kind: 'label',
        label: {
          text: item.name,
          x: nameX,
          y: baselineOf(contentTop, 18),
          size: 18,
          weight: 600,
          color: C.ink,
          maxWidth: maxTextW,
        },
      })
      ops.push({
        kind: 'label',
        label: {
          text: dong(BigInt(item.unitPrice)) + ' / phần',
          x: nameX,
          y: baselineOf(contentTop + lineHeight(18) + 2, 14),
          size: 14,
          weight: 400,
          color: C.muted,
          maxWidth: maxTextW,
        },
      })
      ops.push({
        kind: 'label',
        label: {
          text: amount,
          x: WIDTH - PAD - 28,
          y: contentTop + (contentH - lineHeight(18)) / 2 + lineHeight(18) * 0.75,
          size: 18,
          weight: 600,
          color: C.ink,
          align: 'right',
        },
      })
      if (index < items.length - 1) ops.push({ kind: 'rule', x: PAD + 28, y: top + rowH, w: INNER - 56 })
    })
    y = cardTop + cardH + GAP
  }

  // Receipt figures.
  const paymentTop = sectionLabel(ctx, ops, y, 'Chi tiết thanh toán')
  const paymentRowH = 14 + lineHeight(17) + 14
  const totalRowH = 18 + lineHeight(20) + 16
  const figures: { name: string; value: string; accent?: boolean }[] = [
    { name: 'Tiền món thực tế', value: dong(BigInt(bill.tFood)) },
    { name: 'Phí giao hàng', value: '+ ' + dong(BigInt(bill.fShip)) },
    { name: 'Giảm giá', value: '− ' + dong(BigInt(bill.vApp)), accent: true },
  ]
  const paymentCardH = 4 + figures.length * (paymentRowH + 1) + totalRowH + 4
  ops.push({ kind: 'box', x: PAD, y: paymentTop, w: INNER, h: paymentCardH, r: 16, fill: C.card, stroke: C.line })
  figures.forEach((row, index) => {
    const top = paymentTop + 4 + index * (paymentRowH + 1)
    const baseY = baselineOf(top + 14, 17)
    ops.push({ kind: 'label', label: { text: row.name, x: PAD + 28, y: baseY, size: 17, weight: 400, color: C.ink } })
    ops.push({
      kind: 'label',
      label: {
        text: row.value,
        x: WIDTH - PAD - 28,
        y: baseY,
        size: 17,
        weight: row.accent ? 700 : 600,
        color: row.accent ? C.brand : C.ink,
        align: 'right',
      },
    })
    ops.push({ kind: 'rule', x: PAD + 28, y: top + paymentRowH, w: INNER - 56 })
  })
  const totalTop = paymentTop + 4 + figures.length * (paymentRowH + 1)
  const totalBase = baselineOf(totalTop + 18, 20)
  ops.push({
    kind: 'label',
    label: { text: 'Tổng hóa đơn', x: PAD + 28, y: totalBase, size: 20, weight: 800, color: C.ink },
  })
  ops.push({
    kind: 'label',
    label: {
      text: dong(BigInt(bill.receiptTotal)),
      x: WIDTH - PAD - 28,
      y: totalBase,
      size: 20,
      weight: 800,
      color: C.ink,
      align: 'right',
    },
  })
  y = paymentTop + paymentCardH + GAP

  // Split per member and the Host's real cost.
  const sharesTop = sectionLabel(ctx, ops, y, 'Chia tiền')
  const memberRowH = 14 + lineHeight(17) + 14
  const roundingRowH = 14 + lineHeight(15) + 18
  const hostTextH = lineHeight(17) + 2 + lineHeight(14)
  const hostH = 18 + Math.max(hostTextH, lineHeight(30)) + 18
  const sharesCardH = 4 + bill.shares.length * (memberRowH + 1) + roundingRowH + hostH + 24
  ops.push({ kind: 'box', x: PAD, y: sharesTop, w: INNER, h: sharesCardH, r: 16, fill: C.card, stroke: C.line })
  bill.shares.forEach((share, index) => {
    const top = sharesTop + 4 + index * (memberRowH + 1)
    const baseY = baselineOf(top + 14, 17)
    const member = room.participants.find((p) => p.id === share.participantId)
    const amount = dong(BigInt(share.amountDue))
    const amountW = textWidth(ctx, amount, 600, 17)
    const nameX = PAD + 28
    // The Host is marked so the group can see which share carries the rounding remainder.
    const tagText = 'Chủ phòng'
    const tagH = 3 + lineHeight(13) + 3
    const tagW = member?.isHost ? textWidth(ctx, tagText, 700, 13) + 18 : 0
    const nameLimit = INNER - 56 - amountW - 24 - (tagW ? tagW + 8 : 0)
    setFont(ctx, 400, 17)
    const name = fit(ctx, member?.displayName || 'Thành viên', nameLimit)
    ops.push({
      kind: 'label',
      label: { text: name, x: nameX, y: baseY, size: 17, weight: 400, color: C.ink, maxWidth: nameLimit },
    })
    if (tagW) {
      const tagX = nameX + ctx.measureText(name).width + 8
      const tagTop = top + 14 + (lineHeight(17) - tagH) / 2
      ops.push({ kind: 'box', x: tagX, y: tagTop, w: tagW, h: tagH, r: 8, fill: C.tint })
      ops.push({
        kind: 'label',
        label: {
          text: tagText,
          x: tagX + tagW / 2,
          y: tagTop + 3 + lineHeight(13) * 0.75,
          size: 13,
          weight: 700,
          color: C.brand,
          align: 'center',
        },
      })
    }
    ops.push({
      kind: 'label',
      label: { text: amount, x: WIDTH - PAD - 28, y: baseY, size: 17, weight: 600, color: C.ink, align: 'right' },
    })
    ops.push({ kind: 'rule', x: PAD + 28, y: top + memberRowH, w: INNER - 56 })
  })
  const roundingTop = sharesTop + 4 + bill.shares.length * (memberRowH + 1)
  const roundingBase = baselineOf(roundingTop + 14, 15)
  const remainder = BigInt(bill.rHost)
  ops.push({
    kind: 'label',
    label: { text: 'Chênh lệch làm tròn', x: PAD + 28, y: roundingBase, size: 15, weight: 400, color: C.muted },
  })
  ops.push({
    kind: 'label',
    label: {
      text: signed(remainder),
      x: WIDTH - PAD - 28,
      y: roundingBase,
      size: 15,
      weight: 400,
      color: C.muted,
      align: 'right',
    },
  })

  const hostTop = roundingTop + roundingRowH
  const hostX = PAD + 28
  const hostW = INNER - 56
  ops.push({ kind: 'box', x: hostX, y: hostTop, w: hostW, h: hostH, r: 12, fill: C.tint })
  const hostTextX = hostX + 20
  const hostTitleTop = hostTop + 18
  ops.push({
    kind: 'label',
    label: {
      text: 'Phần thực tế của chủ phòng',
      x: hostTextX,
      y: baselineOf(hostTitleTop, 17),
      size: 17,
      weight: 700,
      color: C.hostInk,
    },
  })
  const hostSub =
    remainder === 0n ? 'không có chênh lệch làm tròn' : 'đã tính chênh lệch làm tròn ' + signed(remainder)
  ops.push({
    kind: 'label',
    label: {
      text: hostSub,
      x: hostTextX,
      y: baselineOf(hostTitleTop + lineHeight(17) + 2, 14),
      size: 14,
      weight: 400,
      color: C.hostInk,
    },
  })
  const hostCost = BigInt(bill.hostCost)
  const hostValue = hostCost < 0n ? '− ' + unsigned(hostCost) : dong(hostCost)
  const hostBase = hostTop + 18 + (Math.max(hostTextH, lineHeight(30)) - lineHeight(30)) / 2 + lineHeight(30) * 0.75
  ops.push({
    kind: 'label',
    label: {
      text: hostValue,
      x: WIDTH - PAD - 28 - 20,
      y: hostBase,
      size: 30,
      weight: 800,
      color: C.hostInk,
      align: 'right',
    },
  })

  return sharesTop + sharesCardH + PAD
}

function paint(ctx: CanvasRenderingContext2D, ops: Op[], height: number, scale: number, logo: HTMLImageElement | null) {
  const canvas = ctx.canvas
  canvas.width = WIDTH * scale
  canvas.height = Math.ceil(height * scale)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = C.paper
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.textBaseline = 'alphabetic'
  for (const op of ops) {
    if (op.kind === 'logo') {
      if (logo) ctx.drawImage(logo, op.x, op.y, op.size, op.size)
    } else if (op.kind === 'box') {
      roundRect(ctx, op.x, op.y, op.w, op.h, op.r)
      ctx.fillStyle = op.fill
      ctx.fill()
      if (op.stroke) {
        roundRect(ctx, op.x + 0.5, op.y + 0.5, op.w - 1, op.h - 1, Math.max(0, op.r - 0.5))
        ctx.strokeStyle = op.stroke
        ctx.lineWidth = 1
        ctx.stroke()
      }
    } else if (op.kind === 'rule') {
      ctx.fillStyle = C.line
      ctx.fillRect(op.x, op.y, op.w, 1)
    } else {
      const label = op.label
      setFont(ctx, label.weight, label.size, label.tracking ?? 0)
      ctx.fillStyle = label.color
      ctx.textAlign = label.align ?? 'left'
      ctx.fillText(label.maxWidth ? fit(ctx, label.text, label.maxWidth) : label.text, label.x, label.y)
    }
  }
}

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
  const [logo] = await Promise.all([loadLogo(), loadFonts()])
  const ops: Op[] = []
  const height = plan(ctx, ops, room, items, bill)
  // Twice the artboard keeps text sharp on phones while staying under the largest canvas side limit.
  paint(ctx, ops, height, height * 2 <= 16000 ? 2 : 1, logo)
  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  if (link.href === 'data:,') throw new Error('Hóa đơn quá dài để xuất ảnh.')
  link.download = 'LunchSync-' + room.id + '.png'
  link.click()
}
