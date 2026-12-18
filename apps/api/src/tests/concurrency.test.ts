import type { MyPayment, OrderList, Room, RoomEvent } from '@lunchsync/contracts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { io, type Socket } from 'socket.io-client'
import { createApp } from '../app'
import { Database } from '../common/persistence'
import { canEdit } from '../modules/order/order.controller'
import { SessionScheduler } from '../subsystems/scheduler'

const oneHourFromNow = () => new Date(Date.now() + 3_600_000).toISOString()
const item = { name: 'Cơm gà', quantity: 1, unitPrice: '45000' }

test('server cut-off is exclusive, even before the scheduler changes state', () => {
  const room = { state: 'ORDERING' as const, cut_off_time: new Date(1000) }
  assert.equal(canEdit(room, 999), true)
  assert.equal(canEdit(room, 1000), false)
  assert.equal(canEdit(room, 1001), false)
  assert.equal(canEdit({ ...room, state: 'LOCKED' }, 999), false)
})

function subscribe(origin: string, cookie: string, transport: 'polling' | 'websocket') {
  return io(origin, {
    forceNew: true,
    autoConnect: false,
    reconnection: false,
    timeout: 10_000,
    transports: [transport],
    extraHeaders: { Cookie: cookie },
  })
}

async function joinChannel(socket: Socket, roomId: string) {
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve)
    socket.once('connect_error', reject)
    socket.connect()
  })
  assert.deepEqual(await socket.timeout(10_000).emitWithAck('joinRoom', roomId), { ok: true })
}

// The test listener is attached before any HTTP writes to catch fast notifications.
function waitForUpdates(socket: Socket, roomId: string, name: RoomEvent, count: number) {
  return new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Missing ' + name + ' updates: ' + count)), 10_000).unref()
    function onUpdate(event: { roomId: string }) {
      if (event.roomId !== roomId || --count !== 0) return
      clearTimeout(timer)
      socket.off(name, onUpdate)
      resolve(performance.now())
    }
    socket.on(name, onUpdate)
  })
}

test('concurrent guests, live ordering, lock recovery and reopen', { timeout: 90_000 }, async (t) => {
  const original = { ...process.env }
  delete process.env.DATABASE_URL
  process.env.PGLITE_DIR = 'memory://'
  process.env.REMINDER_MINUTES = '30'
  const sockets: Socket[] = []
  const app = await createApp()
  t.after(async () => {
    for (const socket of sockets) socket.disconnect()
    await app.close()
    process.env = original
  })
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const url = origin + '/api'
  const db = app.get(Database)
  const scheduler = app.get(SessionScheduler)

  function post(path: string, data: object, cookie = '', method = 'POST') {
    return fetch(url + path, {
      method,
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify(data),
    })
  }
  async function guest(path: string, data: object) {
    const res = await post(path, data)
    assert.ok(res.ok, path + ' returned ' + res.status)
    const cookie = res.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie && cookie.startsWith('ls_guest='))
    const room = (await res.json()) as Room
    return { room, cookie }
  }

  const host = await guest('/rooms', {
    name: 'Concurrency',
    displayName: 'Host',
    cutOffTime: oneHourFromNow(),
  })
  const { id, pin } = host.room
  const path = '/rooms/' + id
  const guests = await Promise.all(
    Array.from({ length: 29 }, (_, n) => guest('/rooms/join', { displayName: 'Bạn ' + (n + 1), pin })),
  )
  const clients = [host, ...guests]
  assert.equal(new Set(clients.map((c) => c.room.me.id)).size, 30)
  const members = await db.query('SELECT guest_id FROM participant WHERE room_id = $1', [id])
  assert.equal(new Set(members.map((m) => m.guest_id)).size, 30)

  // Include a client without WebSocket support in every broadcast.
  for (const [n, client] of clients.entries()) {
    sockets.push(subscribe(origin, client.cookie, n === 0 ? 'polling' : 'websocket'))
  }
  await Promise.all(sockets.map((socket) => joinChannel(socket, id)))
  const writers = guests.slice(0, 10)

  async function broadcast(event: RoomEvent, writes: Array<() => Promise<Response>>) {
    const notifications = sockets.map((socket) => waitForUpdates(socket, id, event, writes.length))
    const start = performance.now()
    const [arrival] = await Promise.all([
      Promise.all(notifications),
      Promise.all(
        writes.map(async (write) => {
          const res = await write()
          assert.ok(res.ok, event + ' failed with ' + res.status + ' ' + (await res.text()))
        }),
      ),
    ])
    const delay = Math.ceil(Math.max(...arrival) - start)
    t.diagnostic(
      event + ' × ' + writes.length + ' → 30 clients (29 WebSocket, 1 polling), last update in ' + delay + ' ms',
    )
    assert.ok(delay <= 2000, 'Real-time target exceeded: ' + delay + ' ms')
  }

  await broadcast('room.stateChanged', [
    () =>
      post(
        path + '/polls',
        {
          candidates: [{ restaurantName: 'Quán A' }, { restaurantName: 'Quán B' }],
          votingDeadline: new Date(Date.now() + 600_000).toISOString(),
        },
        host.cookie,
      ),
  ])
  const readRoom = async () => {
    const res = await fetch(url + path, { headers: { cookie: host.cookie } })
    assert.ok(res.ok)
    return (await res.json()) as Room
  }
  const { poll } = await readRoom()
  assert.ok(poll)
  const pollPath = '/polls/' + poll.id
  await broadcast(
    'poll.tallyUpdated',
    writers.map((g) => () => post(pollPath + '/vote', { optionId: poll.options[0].id }, g.cookie, 'PUT')),
  )
  assert.equal((await readRoom()).poll?.options[0].votes, 10)
  await broadcast('room.stateChanged', [() => post(pollPath + '/close', {}, host.cookie)])
  assert.equal((await readRoom()).state, 'ORDERING')

  const submit = () => writers.map((g) => post(path + '/items', item, g.cookie))
  const orders = async (cookie: string) => {
    const res = await fetch(url + path + '/items', { headers: { cookie } })
    assert.ok(res.ok)
    return (await res.json()) as OrderList
  }

  await broadcast(
    'order.listUpdated',
    writers.map((g) => () => post(path + '/items', item, g.cookie)),
  )
  const snapshots = await Promise.all(clients.map((c) => orders(c.cookie)))
  const expected = writers.map((g) => g.room.me.id).sort()
  for (const snapshot of snapshots) {
    assert.equal(snapshot.total, '450000')
    assert.deepEqual(snapshot.items.map((line) => line.participantId).sort(), expected)
  }

  // A server recovering after the deadline must serialize with any pending writes.
  await db.query("UPDATE room SET cut_off_time = clock_timestamp() - interval '1 second' WHERE room_id = $1", [id])
  const [late] = await Promise.all([
    Promise.all(submit()),
    scheduler.recoverOnStartup(),
    scheduler.recoverOnStartup(),
  ])
  assert.deepEqual(
    late.map((res) => res.status),
    writers.map(() => 409),
  )
  assert.deepEqual(await orders(host.cookie), snapshots[0])
  await scheduler.recoverOnStartup()
  const locks = () =>
    db.query(
      `SELECT action, actor_participant_id FROM room_log
      WHERE room_id=$1 AND old_state='ORDERING' AND new_state='LOCKED'`,
      [id],
    )
  assert.deepEqual(await locks(), [{ action: 'AUTO_LOCK', actor_participant_id: null }])

  assert.ok((await post(path + '/reopen', { cutOffTime: oneHourFromNow() }, host.cookie)).ok)
  await scheduler.recoverOnStartup()
  assert.equal((await locks()).length, 1)
  assert.ok((await post(path + '/items', item, host.cookie)).ok)

  // Either side can win the race. Only acknowledged orders may be persisted.
  const [manual, racing] = await Promise.all([
    Promise.all([post(path + '/lock', {}, host.cookie), post(path + '/lock', {}, host.cookie)]),
    Promise.all(submit()),
  ])
  assert.equal(manual.filter((res) => res.ok).length, 1)
  assert.equal(manual.filter((res) => res.status === 409).length, 1)
  assert.ok(racing.every((res) => res.ok || res.status === 409))
  const final = await orders(host.cookie)
  const accepted = racing.filter((res) => res.ok).length
  assert.equal(final.items.length, 11 + accepted)
  assert.equal(final.total, String((11 + accepted) * 45000))
  const log = await locks()
  assert.equal(log.length, 2)
  assert.deepEqual(
    log.find((row) => row.action === 'LOCK'),
    { action: 'LOCK', actor_participant_id: host.room.me.id },
  )
  assert.equal((await post(path + '/items', item, host.cookie)).status, 409)

  const profile = { bankBin: '970422', accountNumber: '0000000000', accountName: 'TEST HOST' }
  assert.ok((await post('/me/payment-profile?roomId=' + id, profile, host.cookie, 'PUT')).ok)
  const receipt = { tFood: final.total, fShip: '0', vApp: '0' }
  const settle = () => post(path + '/settlement', receipt, host.cookie)
  const submissions = await Promise.all([settle(), settle()])
  assert.equal(submissions.filter((res) => res.ok).length, 1)
  assert.equal(submissions.filter((res) => res.status === 409).length, 1)
  const payments = await Promise.all(
    writers.map(async (writer) => {
      const res = await fetch(url + path + '/my-payment', { headers: { cookie: writer.cookie } })
      assert.ok(res.ok)
      const { payment, qr } = (await res.json()) as MyPayment
      assert.ok(payment && qr)
      assert.equal(payment.participantId, writer.room.me.id)
      assert.equal(payment.amountDue, final.subtotals[payment.participantId])
      assert.ok(qr.payload.includes(payment.transferRef))
      return payment
    }),
  )
  assert.equal(new Set(payments.map((p) => p.transferRef)).size, 10)

  // Observe every socket, including the 19 participants without orders.
  const reminders: number[] = []
  const statusUpdates = clients.map(() => [] as string[])
  sockets.forEach((socket, index) => {
    socket.on('payment.reminder', () => reminders.push(index))
    socket.on('payment.statusChanged', (event) => statusUpdates[index].push(event.paymentId))
  })
  const report = (index: number) => post('/payments/' + payments[index].id + '/report', {}, writers[index].cookie)
  const reported = await Promise.all(writers.map((_, index) => report(index)))
  assert.ok(reported.every((res) => res.ok))
  const reject = await post('/payments/' + payments[0].id + '/reject', { reason: 'Chưa nhận' }, host.cookie)
  assert.ok(reject.ok)

  // Nine reports awaiting confirmation must not receive the disputed payer's reminder.
  await db.query("UPDATE payment SET last_reminded_at=clock_timestamp() - interval '1 hour' WHERE room_id=$1", [
    id,
  ])
  await Promise.all([scheduler.remind(), scheduler.remind()])
  assert.ok((await report(0)).ok)
  const confirmed = await Promise.all(payments.map((p) => post('/payments/' + p.id + '/confirm', {}, host.cookie)))
  assert.ok(confirmed.every((res) => res.ok))
  assert.equal((await readRoom()).state, 'CLOSED')
  const closed = await db.query("SELECT action FROM room_log WHERE room_id=$1 AND new_state='CLOSED'", [id])
  assert.deepEqual(closed, [{ action: 'AUTO_CLOSE' }])

  // Round-trip acknowledgements drain previously sent messages without arbitrary sleeps.
  await Promise.all(sockets.map((socket) => socket.timeout(10_000).emitWithAck('joinRoom', id)))
  assert.deepEqual(reminders, [1])
  assert.equal(statusUpdates[0].length, 22)
  payments.forEach((p, i) => {
    assert.deepEqual(statusUpdates[i + 1], Array(i === 0 ? 4 : 2).fill(p.id))
  })
  assert.deepEqual(statusUpdates.slice(writers.length + 1).flat(), [])
})
