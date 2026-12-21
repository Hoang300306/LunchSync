import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { Pool } from 'pg'
import { Database } from './index'

const testUrl = process.env.TEST_DATABASE_URL

for (const backend of testUrl ? ['PGlite', 'PostgreSQL'] : ['PGlite']) {
  test(backend + ' | migrations and database invariants', async (t) => {
    // Never run test fixtures in the configured application database.
    const original = { ...process.env }
    const db = new Database()
    const schema = 'ls_test_' + randomUUID().replaceAll('-', '')
    let admin: Pool | undefined
    t.after(async () => {
      process.env = original
      await db.onModuleDestroy()
      if (admin) {
        try {
          await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
        } finally {
          await admin.end()
        }
      }
    })

    if (backend === 'PostgreSQL' && testUrl) {
      admin = new Pool({ connectionString: testUrl })
      await admin.query('CREATE SCHEMA ' + schema)
      const url = new URL(testUrl)
      url.searchParams.set('options', '-c search_path=' + schema)
      process.env.DATABASE_URL = url.href
    } else {
      delete process.env.DATABASE_URL
      process.env.PGLITE_DIR = 'memory://'
    }

    await db.onModuleInit()
    await t.test('loads the schema and catalog, no real or demo participants', async () => {
      const migrations = await db.query('SELECT filename FROM lunchsync_migration ORDER BY filename')
      assert.deepEqual(
        migrations.map((row) => row.filename.slice(0, 3)),
        ['001', '002', '003', '004', '005', '006', '007', '008', '009', '010'],
      )
      const [catalog] = await db.query(`
        SELECT count(*) FILTER (WHERE is_active)::int AS active,
               count(*) FILTER (WHERE NOT is_active)::int AS inactive FROM dish_catalog`)
      assert.ok(catalog.active > 1)
      assert.equal(catalog.inactive, 1)
      assert.deepEqual(await db.query('SELECT * FROM guest'), [])
    })

    await db.query(await readFile(resolve(__dirname, '../../../../../database/seeds/meal-89.sql'), 'utf8'))
    const [host, member] = await db.query('SELECT * FROM participant ORDER BY joined_at')
    const roomId = host.room_id
    const [otherRoom] = await db.query(
      `
      INSERT INTO room(name, pin, url, host_guest_id, cut_off_time)
      VALUES ('Other', 'OTHER1', '/join/OTHER1', $1, now()) RETURNING room_id`,
      [member.guest_id],
    )
    const [otherHost] = await db.query(
      `
      INSERT INTO participant(room_id, guest_id, display_name, is_host)
      VALUES ($1, $2, 'An', true) RETURNING participant_id`,
      [otherRoom.room_id, member.guest_id],
    )

    await t.test('active PIN, guest, host and policy are unique per room', async () => {
      assert.equal(host.is_host, true)
      assert.equal(member.is_host, false)
      assert.ok(host.joined_at instanceof Date)
      await assert.rejects(db.query("UPDATE room SET pin = 'DEMO89' WHERE room_id = $1", [otherRoom.room_id]), {
        code: '23505',
      })
      await assert.rejects(
        db.query(
          `
        INSERT INTO participant(room_id, guest_id, display_name) VALUES ($1, $2, 'Duplicated')`,
          [roomId, member.guest_id],
        ),
        { code: '23505' },
      )
      await assert.rejects(
        db.query(
          `
        UPDATE participant SET is_host = false WHERE participant_id = $1`,
          [host.participant_id],
        ),
        { code: '23514' },
      )
      await assert.rejects(db.query('INSERT INTO split_policy(room_id) VALUES ($1)', [roomId]), { code: '23505' })
    })

    await t.test('poll only accepts its own options and its own room participants', async () => {
      const options = []
      for (const room of [roomId, otherRoom.room_id]) {
        const [poll] = await db.query(
          'INSERT INTO poll(room_id, voting_deadline) VALUES ($1, now()) RETURNING poll_id',
          [room],
        )
        const [option] = await db.query(
          "INSERT INTO poll_option(poll_id, restaurant_name) VALUES ($1,'Quán A') RETURNING *",
          [poll.poll_id],
        )
        options.push(option)
      }
      const [own, foreign] = options
      const vote = 'INSERT INTO vote(poll_id, option_id, participant_id) VALUES ($1, $2, $3)'
      await assert.rejects(db.query(vote, [own.poll_id, foreign.option_id, member.participant_id]), {
        code: '23503',
      })
      await assert.rejects(db.query(vote, [own.poll_id, own.option_id, otherHost.participant_id]), {
        code: '23503',
      })
      await db.query(vote, [own.poll_id, own.option_id, member.participant_id])
      await assert.rejects(db.query(vote, [own.poll_id, own.option_id, member.participant_id]), { code: '23505' })
      await assert.rejects(
        db.query('UPDATE poll SET winner_option_id = $1 WHERE poll_id = $2', [foreign.option_id, own.poll_id]),
        { code: '23503' },
      )
    })

    await t.test('exact totals, member-only shares and cascading item deletion', async () => {
      const [receipt] = await db.query('SELECT sum(quantity * unit_price) AS total FROM order_item')
      assert.equal(receipt.total, '210000')
      const [item] = await db.query(
        `
        INSERT INTO order_item(room_id, participant_id, name, quantity, unit_price, is_shared)
        VALUES ($1, $2, 'Chung', 1, 9007199254740993, true) RETURNING item_id, unit_price`,
        [roomId, host.participant_id],
      )
      assert.equal(item.unit_price, '9007199254740993')
      const share = 'INSERT INTO item_share(item_id, participant_id) VALUES ($1, $2)'
      await assert.rejects(db.query(share, [item.item_id, otherHost.participant_id]), { code: '23503' })
      await db.query(share, [item.item_id, member.participant_id])
      await assert.rejects(db.query(share, [item.item_id, member.participant_id]), { code: '23505' })
      await db.query('DELETE FROM order_item WHERE item_id = $1', [item.item_id])
      assert.deepEqual(await db.query('SELECT * FROM item_share'), [])
    })

    const settle = `INSERT INTO settlement(room_id, t_food, f_ship, v_app, receipt_total, r_host, policy_snapshot)
                    VALUES ($1, 210000, 20000, 30000, $2, -1000, '{"version":1}')`
    const collect = `INSERT INTO payment(room_id, participant_id, amount_due, transfer_ref)
                     VALUES ($1, $2, 44000, 'TEST89') RETURNING *`
    await t.test('rejected settlement or payment cannot leave partial state', async () => {
      await assert.rejects(db.query(settle, [roomId, 201000]), { code: '23514' })
      await assert.rejects(
        db.transaction(async (tx) => {
          await tx.query(settle, [roomId, 200000])
          await tx.query("UPDATE room SET state='SETTLING' WHERE room_id=$1", [roomId])
          await tx.query(collect, [roomId, otherHost.participant_id])
        }),
        { code: '23503' },
      )
      assert.deepEqual(await db.query('SELECT * FROM settlement'), [])
      assert.deepEqual(await db.query('SELECT state FROM room WHERE room_id=$1', [roomId]), [{ state: 'LOCKED' }])
    })

    await t.test('receipt bytes belong to one payment report, with a same-room actor', async () => {
      const [payment] = await db.transaction(async (tx) => {
        await tx.query(settle, [roomId, 200000])
        await tx.query("UPDATE room SET state='SETTLING' WHERE room_id=$1", [roomId])
        return tx.query(collect, [roomId, member.participant_id])
      })
      assert.equal(payment.status, 'UNPAID')
      await assert.rejects(db.query(collect, [roomId, member.participant_id]), { code: '23505' })
      const report = `INSERT INTO payment_history(payment_id, from_status, to_status, changed_by)
                      VALUES ($1, 'UNPAID', 'REPORTED_PAID', $2) RETURNING history_id`
      await assert.rejects(db.query(report, [payment.payment_id, otherHost.participant_id]), { code: '23503' })
      const [event] = await db.query(report, [payment.payment_id, member.participant_id])
      const bytes = Buffer.from([0xff, 0xd8, 0xff, 0, 0x5c, 0xff, 0xd9])
      const attach = 'INSERT INTO payment_receipt(history_id, image) VALUES ($1, $2)'
      await db.query(attach, [event.history_id, bytes])
      await assert.rejects(db.query(attach, [event.history_id, bytes]), { code: '23505' })
      assert.deepEqual(await db.query('SELECT image FROM payment_receipt'), [{ image: bytes }])
      await db.query('DELETE FROM payment_history WHERE history_id = $1', [event.history_id])
      assert.deepEqual(await db.query('SELECT * FROM payment_receipt'), [])
    })
  })
}
