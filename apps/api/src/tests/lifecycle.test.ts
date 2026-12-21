import { after, before, test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PNG } from 'pngjs'
import type { INestApplication } from '@nestjs/common'
import type {
  Breakdown,
  ItemInput,
  MyPayment,
  OrderList,
  Payment,
  PaymentDetail,
  Profile,
  Room,
  RoomSummary,
} from '@lunchsync/contracts'
import { createApp } from '../app'
import { Database } from '../common/persistence'
import { SessionScheduler } from '../subsystems/scheduler'

let app: INestApplication
let url: string
const originalEnv = { ...process.env }

before(async () => {
  // The integration suite always uses a fresh database, even on developer machines.
  delete process.env.DATABASE_URL
  process.env.PGLITE_DIR = 'memory://'
  app = await createApp()
  await app.listen(0, '127.0.0.1')
  url = (await app.getUrl()) + '/api'
})

after(async () => {
  await app?.close()
  process.env = originalEnv
})

// One browser cookie jar per actor. All authorization checks go through the HTTP guard.
class Browser {
  private cookie = ''

  async request(method: string, path: string, data?: unknown) {
    const headers = new Headers()
    if (this.cookie) headers.set('Cookie', this.cookie)
    if (data !== undefined && !(data instanceof FormData)) headers.set('Content-Type', 'application/json')
    const body = data instanceof FormData ? data : JSON.stringify(data)
    const response = await fetch(url + path, { method, headers, body })
    const guestCookie = response.headers.getSetCookie().find((value) => value.startsWith('ls_guest='))
    if (guestCookie) {
      assert.match(guestCookie, /;\s*HttpOnly/i)
      this.cookie = guestCookie.split(';')[0]
    }
    return response
  }

  async json<T>(method: string, path: string, data?: unknown): Promise<T> {
    const response = await this.request(method, path, data)
    const text = await response.text()
    assert.ok(response.ok, `${method} ${path} returned ${response.status} ${text}`)
    return (text ? JSON.parse(text) : undefined) as T
  }

  get<T>(path: string) {
    return this.json<T>('GET', path)
  }
  post<T = unknown>(path: string, data: unknown = {}) {
    return this.json<T>('POST', path, data)
  }

  async denied(method: string, path: string, data?: unknown, status?: number) {
    const response = await this.request(method, path, data)
    await response.arrayBuffer()
    const expected = status ? response.status === status : response.status >= 400 && response.status < 500
    assert.ok(expected, `${method} ${path} expected ${status ?? '4xx'}, got ${response.status}`)
  }
}

const deadline = () => new Date(Date.now() + 3600000).toISOString()

test('Guest returning via PIN, favorites, vote changes, timed poll close, shared items and removal', async () => {
  const owner = new Browser(),
    guest = new Browser(),
    outsider = new Browser()
  const room = await createRoom(owner)
  const path = '/rooms/' + room.id
  const other = await createRoom(outsider)
  const join = await guest.post<Room>('/rooms/join', { pin: room.pin, displayName: 'Linh' })
  const repeat = await guest.post<Room>('/rooms/join', { pin: room.pin })
  assert.equal(repeat.me.id, join.me.id)
  assert.equal(repeat.participants.length, 2)
  await guest.denied('PATCH', path + '/cutoff', { cutOffTime: deadline() }, 403)
  await owner.json('PATCH', path + '/cutoff', { cutOffTime: deadline() })
  await owner.post('/me/favorites', { name: 'Bếp', deepLink: 'https://food.example.org/1' })
  const [fav] = await owner.get<{ id: string; name: string; deepLink: string }[]>('/me/favorites')
  assert.equal(fav.name, 'Bếp')
  await guest.denied('DELETE', '/me/favorites/' + fav.id)
  await owner.json('DELETE', '/me/favorites/' + fav.id)
  assert.deepEqual(await owner.get('/me/favorites'), [])
  const votingDeadline = new Date(Date.now() + 900000).toISOString()
  await owner.post(path + '/polls', {
    candidates: [{ restaurantName: fav.name, deepLink: fav.deepLink }, { restaurantName: 'Phở' }],
    votingDeadline,
  })
  await owner.denied('PATCH', path + '/cutoff', { cutOffTime: new Date(Date.now() + 60000).toISOString() }, 409)
  const poll = (await guest.get<Room>(path)).poll!
  const vote = '/polls/' + poll.id + '/vote'
  for (const option of poll.options) await guest.json('PUT', vote, { optionId: option.id })
  const current = (await owner.get<Room>(path)).poll!
  assert.deepEqual(
    current.options.map((o) => o.votes),
    [0, 1],
  )
  assert.equal(current.myVote, null)
  await app
    .get(Database)
    .query("UPDATE poll SET voting_deadline=now()-interval '1 minute' WHERE poll_id=$1", [poll.id])
  await app.get(SessionScheduler).recoverOnStartup()
  const opened = await owner.get<Room>(path)
  assert.equal(opened.state, 'ORDERING')
  assert.equal(opened.restaurantName, poll.options[1].restaurantName)
  await guest.denied('PUT', vote, { optionId: poll.options[0].id }, 409)
  await guest.denied('POST', path + '/items', item('abc'), 422)
  await guest.denied('POST', path + '/items', { ...item('12000'), isShared: true }, 422)
  await guest.denied('POST', path + '/items', { ...item('12000'), sharedIds: [other.me.id] }, 403)
  await guest.denied('POST', path + '/items', { ...item('12000'), sharedIds: [join.me.id, join.me.id] }, 422)
  const { id } = await guest.post<{ id: string }>(path + '/items', {
    ...item('10001'),
    sharedIds: [join.me.id, room.me.id],
  })
  const totals = (await guest.get<OrderList>(path + '/items')).subtotals
  assert.equal(totals[room.me.id], '5001')
  assert.equal(totals[join.me.id], '5000')
  await owner.denied('PUT', '/items/' + id, item('14000'), 403)
  await guest.json('PUT', '/items/' + id, item('14000'))
  assert.equal((await guest.get<OrderList>(path + '/items')).subtotals[join.me.id], '14000')
  await guest.json('DELETE', '/items/' + id)
  assert.equal((await owner.get<OrderList>(path + '/items')).total, '0')
})

test('A non-ordering Host sees the signed 1,000 VND surplus in case 03', async () => {
  const owner = new Browser(),
    a = new Browser(),
    b = new Browser()
  const { id, pin } = await createRoom(owner)
  const path = '/rooms/' + id
  await owner.post(path + '/open')
  for (const guest of [a, b]) {
    await guest.post('/rooms/join', { pin, displayName: 'Guest' })
    await guest.post(path + '/items', item('20000'))
  }
  await owner.post(path + '/lock')
  await owner.post(path + '/settlement', { tFood: '40000', fShip: '1000', vApp: '0' })
  const bill = await owner.get<Breakdown>(path + '/breakdown')
  assert.equal(bill.rHost, '-1000')
  assert.equal(bill.hostCost, '-1000')
  assert.equal(bill.receiptTotal, '41000')
  const payments = await owner.get<Payment[]>(path + '/payments')
  assert.deepEqual(
    payments.map((p) => p.amountDue),
    ['21000', '21000'],
  )
})
const item = (unitPrice: string): ItemInput => ({
  name: 'Cơm trưa',
  quantity: 1,
  unitPrice,
  note: '',
  sharedIds: [],
})
const profile: Profile = { bankBin: '970422', accountNumber: '0123456789', accountName: 'NGUYEN VAN A' }
const receipt = { tFood: '210000', fShip: '20000', vApp: '30000' }

async function createRoom(host: Browser) {
  return host.post<Room>('/rooms', { displayName: 'Host', name: 'Ăn trưa', cutOffTime: deadline() })
}

function attachment() {
  const image = new PNG({ width: 16, height: 16 })
  image.data.fill(255)
  const file = new Blob([new Uint8Array(PNG.sync.write(image))], { type: 'image/png' })
  const form = new FormData()
  form.set('receipt', file, 'bien-lai.png')
  return form
}

test('Hóa đơn tr. 89 · bốn người đặt món, đối soát tranh chấp và tự đóng phòng', async () => {
  const host = new Browser(),
    an = new Browser(),
    binh = new Browser(),
    chi = new Browser()
  const outsider = new Browser()
  await createRoom(outsider) // Authenticated Host in another room
  const room = await createRoom(host)
  const path = '/rooms/' + room.id
  const profilePath = '/me/payment-profile?roomId=' + room.id
  const { pin } = room
  assert.equal(room.state, 'DRAFT')
  assert.ok(room.me.isHost)
  const anId = (await an.post<Room>('/rooms/join', { pin, displayName: 'An' })).me.id
  const binhId = (await binh.post<Room>('/rooms/join', { pin, displayName: 'Bình' })).me.id
  const chiId = (await chi.post<Room>('/rooms/join', { pin, displayName: 'Chi' })).me.id
  const rejoined = await an.post<Room>('/rooms/join', { pin })
  assert.equal(rejoined.me.id, anId)
  assert.equal(rejoined.participants.length, 4)
  await outsider.denied('GET', path, undefined, 403)
  await an.denied('POST', path + '/open', {}, 403)
  await host.post(path + '/open')

  await host.post(path + '/items', item('58000'))
  await an.post(path + '/items', item('45000'))
  await binh.post(path + '/items', item('72000'))
  await chi.post(path + '/items', item('35000'))
  const board = await chi.get<OrderList>(path + '/items')
  assert.equal(board.total, '210000')
  const anItem = board.items.find((line) => line.participantId === anId)
  assert.ok(anItem)
  await binh.denied('PUT', '/items/' + anItem.id, item('1'), 403)
  await an.denied('POST', path + '/lock', {}, 403)
  await host.post(path + '/lock')
  await an.denied('DELETE', '/items/' + anItem.id)
  await an.denied('POST', path + '/settlement', receipt, 403)
  await host.denied('POST', path + '/settlement', { ...receipt, vApp: '230001' })
  assert.equal((await host.get<Room>(path)).state, 'LOCKED')
  await host.post(path + '/settlement', receipt)
  await host.denied('POST', path + '/settlement', receipt)
  await host.denied('POST', path + '/reopen', { cutOffTime: deadline() })
  await host.denied('POST', path + '/cancel', {})

  const bill = await an.get<Breakdown>(path + '/breakdown')
  assert.equal(bill.receiptTotal, '200000')
  assert.equal(bill.rHost, '-1000')
  assert.equal(bill.hostCost, '54000')
  assert.deepEqual(Object.fromEntries(bill.shares.map((s) => [s.participantId, s.amountDue])), {
    [room.me.id]: '55000',
    [anId]: '44000',
    [binhId]: '67000',
    [chiId]: '35000',
  })
  await outsider.denied('GET', path + '/breakdown', undefined, 403)
  await binh.denied('GET', path + '/payments', undefined, 403)
  const payments = await host.get<Payment[]>(path + '/payments')
  assert.equal(payments.length, 3)
  assert.equal(
    payments.reduce((sum, p) => sum + BigInt(p.amountDue), 0n),
    146000n,
  )
  assert.ok(payments.every((p) => p.participantId !== room.me.id && p.status === 'UNPAID'))
  assert.equal(new Set(payments.map((p) => p.transferRef)).size, 3)

  const missing = await an.get<MyPayment>(path + '/my-payment')
  assert.equal(missing.profile, null)
  assert.equal(missing.qr, null)
  await binh.denied('PUT', profilePath, profile, 403)
  await host.json('PUT', profilePath, profile)
  await an.denied('GET', profilePath, undefined, 403)
  const saved = await host.get<Profile>(profilePath)
  assert.equal(saved.bankBin, profile.bankBin)
  assert.notEqual(saved.accountNumber, profile.accountNumber)
  const mine = await an.get<MyPayment>(path + '/my-payment')
  assert.ok(mine.qr && mine.payment)
  assert.equal(mine.profile?.accountNumber, profile.accountNumber)
  assert.equal(mine.payment.participantId, anId)
  assert.equal(mine.payment.amountDue, '44000')
  assert.equal(mine.payment.transferRef, missing.payment?.transferRef)
  assert.ok(mine.qr.payload.includes('540544000'))
  assert.ok(mine.qr.payload.includes(mine.payment.transferRef))
  assert.match(mine.qr.image, /^data:image\/png;base64,/)
  const endpoint = '/payments/' + mine.payment.id
  await outsider.denied('GET', endpoint, undefined, 403)
  await binh.denied('GET', endpoint, undefined, 403)
  await binh.denied('POST', endpoint + '/report', {}, 403)
  await host.denied('POST', endpoint + '/report', {}, 403)
  await host.denied('POST', endpoint + '/confirm', {})
  await an.post(endpoint + '/report')
  await an.denied('POST', endpoint + '/confirm', {}, 403)
  await host.denied('POST', endpoint + '/reject', { reason: '  ' })
  const reason = 'Chưa thấy giao dịch'
  await host.post(endpoint + '/reject', { reason })
  const disputed = await an.get<PaymentDetail>(endpoint)
  assert.equal(disputed.status, 'DISPUTED')
  assert.equal(disputed.rejectReason, reason)

  const badFile = new FormData()
  badFile.set('receipt', new Blob(['fake PNG'], { type: 'image/png' }), 'fake.png')
  await an.denied('POST', endpoint + '/report', badFile, 422)
  assert.equal((await an.get<PaymentDetail>(endpoint)).status, 'DISPUTED')
  await an.post(endpoint + '/report', attachment())
  const reported = await host.get<PaymentDetail>(endpoint)
  assert.equal(reported.status, 'REPORTED_PAID')
  assert.deepEqual(
    reported.history.map((h) => h.toStatus),
    ['REPORTED_PAID', 'DISPUTED', 'REPORTED_PAID'],
  )
  assert.ok(reported.receiptId)
  const photo = endpoint + '/receipts/' + reported.receiptId
  for (const actor of [an, host]) {
    const response = await actor.request('GET', photo)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type') ?? '', /^image\/jpeg/)
    assert.equal(Buffer.from(await response.arrayBuffer()).readUInt16BE(0), 0xffd8)
  }
  await binh.denied('GET', photo, undefined, 403)
  await outsider.denied('GET', photo, undefined, 403)
  const exportBill = await binh.get<Breakdown>(path + '/bill-export')
  assert.equal(exportBill.receiptTotal, '200000')
  for (const value of [
    profile.accountNumber,
    reason,
    mine.payment.transferRef,
    reported.receiptId,
    'REPORTED_PAID',
  ]) {
    assert.ok(!JSON.stringify(exportBill).includes(value), 'Dữ liệu riêng bị lộ qua ảnh hóa đơn')
  }
  // A second dispute can still be resubmitted without attaching another image.
  await host.post(endpoint + '/reject', { reason: 'Kiểm tra lại nội dung' })
  await an.post(endpoint + '/report')
  await host.post(endpoint + '/confirm')
  const confirmed = await an.get<PaymentDetail>(endpoint)
  assert.equal(confirmed.status, 'RECONCILED')
  assert.equal(confirmed.receiptId, null)
  assert.ok(confirmed.history.some((h) => h.reason === reason))
  assert.ok(confirmed.history.some((h) => h.receiptId === reported.receiptId))
  await an.denied('POST', endpoint + '/report', {})

  for (const actor of [binh, chi]) {
    assert.equal((await host.get<Room>(path)).state, 'SETTLING')
    const { payment } = await actor.get<MyPayment>(path + '/my-payment')
    assert.ok(payment)
    await actor.post('/payments/' + payment.id + '/report')
    await host.post('/payments/' + payment.id + '/confirm')
  }
  assert.equal((await host.get<Room>(path)).state, 'CLOSED')
  await outsider.denied('POST', '/rooms/join', { pin })
  assert.equal((await host.get<RoomSummary[]>('/me/history')).find((r) => r.id === room.id)?.amount, '54000')
  assert.equal((await an.get<RoomSummary[]>('/me/history')).find((r) => r.id === room.id)?.amount, '44000')
  assert.ok(!(await outsider.get<RoomSummary[]>('/me/history')).some((r) => r.id === room.id))
})

test('10 thành viên đặt và thanh toán song song, Host gửi hóa đơn hai lần', async () => {
  const host = new Browser()
  const room = await createRoom(host)
  const path = '/rooms/' + room.id
  const members = Array.from({ length: 10 }, () => new Browser())
  await Promise.all(
    members.map((actor, i) =>
      actor.post('/rooms/join', {
        pin: room.pin,
        displayName: 'Thành viên ' + i,
      }),
    ),
  )
  await host.json('PUT', '/me/payment-profile?roomId=' + room.id, profile)
  await host.post(path + '/open')
  await Promise.all(members.map((actor) => actor.post(path + '/items', item('21000'))))
  await host.post(path + '/lock')
  const attempts = await Promise.all([1, 2].map(() => host.request('POST', path + '/settlement', receipt)))
  await Promise.all(attempts.map((r) => r.arrayBuffer()))
  assert.equal(attempts.filter((r) => r.ok).length, 1)
  assert.equal(attempts.filter((r) => r.status === 409).length, 1)
  const ids = await Promise.all(
    members.map(async (actor) => {
      const result = await actor.get<MyPayment>(path + '/my-payment')
      assert.ok(result.qr && result.payment)
      assert.equal(result.payment.amountDue, '20000')
      await actor.post('/payments/' + result.payment.id + '/report')
      return result.payment.id
    }),
  )
  assert.equal(new Set(ids).size, 10)
  await Promise.all(ids.map((id) => host.post('/payments/' + id + '/confirm')))
  const payments = await host.get<Payment[]>(path + '/payments')
  assert.equal(payments.length, 10)
  assert.ok(payments.every((p) => p.status === 'RECONCILED' && !p.isWaived))
  assert.equal((await host.get<Room>(path)).state, 'CLOSED')
})

test('Hóa đơn được giảm toàn bộ tự đóng ngay và không tạo khoản thu 0 đồng', async () => {
  const host = new Browser(),
    member = new Browser()
  const room = await createRoom(host)
  const path = '/rooms/' + room.id
  await member.post('/rooms/join', { pin: room.pin, displayName: 'An' })
  await host.post(path + '/open')
  await member.post(path + '/items', item('210000'))
  await host.post(path + '/lock')
  await host.post(path + '/settlement', { ...receipt, vApp: '230000' })
  assert.equal((await member.get<Room>(path)).state, 'CLOSED')
  assert.equal((await member.get<Breakdown>(path + '/breakdown')).receiptTotal, '0')
  assert.deepEqual(await host.get<Payment[]>(path + '/payments'), [])
})

test('Đóng sớm cần xác nhận miễn khoản còn lại và giữ nguyên tình trạng thanh toán', async () => {
  const host = new Browser(),
    member = new Browser()
  const room = await createRoom(host)
  const path = '/rooms/' + room.id
  await member.post('/rooms/join', { pin: room.pin, displayName: 'An' })
  await host.post(path + '/open')
  await member.post(path + '/items', item('210000'))
  await host.post(path + '/lock')
  await host.post(path + '/settlement', receipt)
  const [payment] = await host.get<Payment[]>(path + '/payments')
  await member.post('/payments/' + payment.id + '/report')
  await host.denied('POST', path + '/close', { waive: false })
  await member.denied('POST', path + '/close', { waive: true }, 403)
  assert.equal((await host.get<Room>(path)).state, 'SETTLING')
  await host.post(path + '/close', { waive: true })
  assert.equal((await host.get<Room>(path)).state, 'CLOSED')
  await host.denied('POST', '/payments/' + payment.id + '/confirm', {})
  const [waived] = await host.get<Payment[]>(path + '/payments')
  assert.equal(waived.status, 'REPORTED_PAID')
  assert.ok(waived.isWaived)
})

test('Mở lại trước quyết toán, hủy phòng và vô hiệu PIN', async () => {
  const host = new Browser(),
    member = new Browser()
  const room = await createRoom(host)
  const path = '/rooms/' + room.id
  await member.post('/rooms/join', { pin: room.pin, displayName: 'An' })
  await host.post(path + '/open')
  await host.post(path + '/lock')
  await host.post(path + '/reopen', { cutOffTime: deadline() })
  await member.post(path + '/items', item('20000'))
  await member.denied('POST', path + '/cancel', {}, 403)
  await host.post(path + '/cancel')
  assert.equal((await member.get<Room>(path)).state, 'CANCELLED')
  await member.denied('POST', path + '/items', item('20000'))
  await new Browser().denied('POST', '/rooms/join', { pin: room.pin, displayName: 'Bình' })
  assert.ok(!(await host.get<RoomSummary[]>('/me/history')).some((r) => r.id === room.id))
})

test('Roll stays hidden until revealed and history keeps the newest 50', async () => {
  const host = new Browser(),
    member = new Browser()
  const room = await createRoom(host)
  const path = '/rooms/' + room.id
  await host.post(path + '/open')

  // Pending roll: neither the room nor the history shows it yet.
  const pending = await host.post<{ id: string; name: string; rollId: string }>(path + '/roll', {})
  assert.equal(typeof pending.rollId, 'string')
  assert.equal((await host.get<Room>(path)).rolledDish, null)
  assert.deepEqual(await host.get(path + '/rolls'), [])
  await host.post(path + '/roll/reveal', { rollId: pending.rollId })
  assert.equal((await host.get<Room>(path)).rolledDish?.id, pending.id)
  const [firstEntry] = await host.get<{ rollNumber: number; dishName: string }[]>(path + '/rolls')
  assert.equal(firstEntry.rollNumber, 1)
  assert.equal(firstEntry.dishName, pending.name)

  // Someone who abandoned the reel is revealed by the scheduler after the grace period.
  const abandoned = await host.post<{ id: string; rollId: string }>(path + '/roll', {})
  await app
    .get(Database)
    .query("UPDATE roll_history SET created_at = now() - interval '1 minute' WHERE roll_id=$1", [abandoned.rollId])
  await app.get(SessionScheduler).recoverOnStartup()
  assert.equal((await host.get<Room>(path)).rolledDish?.id, abandoned.id)

  // Only the roller can reveal their own roll.
  await member.post('/rooms/join', { pin: room.pin, displayName: 'An' })
  const memberRoll = await member.post<{ rollId: string }>(path + '/roll', {})
  await host.denied('POST', path + '/roll/reveal', { rollId: memberRoll.rollId }, 409)
  await member.post(path + '/roll/reveal', { rollId: memberRoll.rollId })

  // 50 more reveals: the table keeps 50 rows but the counter keeps growing.
  for (let i = 0; i < 50; i++) {
    const rolled = await member.post<{ rollId: string }>(path + '/roll', {})
    await member.post(path + '/roll/reveal', { rollId: rolled.rollId })
  }
  const history = await member.get<{ rollNumber: number }[]>(path + '/rolls')
  assert.equal(history.length, 50)
  assert.equal(history[0].rollNumber, 53)
  assert.equal(history[49].rollNumber, 4)
  const [{ count }] = await app
    .get(Database)
    .query('SELECT count(*)::int AS count FROM roll_history WHERE room_id=$1', [room.id])
  assert.equal(count, 50)
})
