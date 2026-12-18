import assert from 'node:assert/strict'
import { test } from 'node:test'
import { paymentStatuses, roomStates, type PaymentStatus, type RoomState } from '@lunchsync/contracts'
import { ConflictException } from '@nestjs/common'
import type { Queryable } from '../../common/persistence'
import { checkPayment, transition } from './state'

// Expected transitions are independently enumerated from the two tables on report page 72.
const validRooms = new Set([
  'DRAFT-ORDERING',
  'DRAFT-DECIDING',
  'DECIDING-ORDERING',
  'ORDERING-LOCKED',
  'LOCKED-ORDERING',
  'LOCKED-SETTLING',
  'SETTLING-CLOSED',
  'DRAFT-CANCELLED',
  'DECIDING-CANCELLED',
  'ORDERING-CANCELLED',
  'LOCKED-CANCELLED',
])
const validPayments = new Set([
  'UNPAID-REPORTED_PAID',
  'REPORTED_PAID-RECONCILED',
  'REPORTED_PAID-DISPUTED',
  'DISPUTED-REPORTED_PAID',
])
test('all 49 room state pairs and their persistence effects', async () => {
  for (const from of roomStates)
    for (const to of roomStates) {
      const room: { room_id: string; state: RoomState } = { room_id: 'one', state: from }
      const statements: string[] = []
      const tx: Queryable = {
        async query<T>(sql: string) {
          statements.push(sql)
          return [{} as T]
        },
      }
      const change = transition(tx, room, to, null, 'TEST')
      if (validRooms.has(from + '-' + to)) {
        await change
        assert.equal(room.state, to)
        assert.equal(statements.length, 2)
        assert.match(statements[1], /room_log/)
      } else {
        await assert.rejects(change, ConflictException)
        assert.equal(room.state, from)
        assert.equal(statements.length, 0)
      }
    }
})
test('all 16 payment state pairs', () => {
  for (const from of paymentStatuses)
    for (const to of paymentStatuses) {
      const change = () => checkPayment(from, to as PaymentStatus)
      if (validPayments.has(from + '-' + to)) assert.doesNotThrow(change)
      else assert.throws(change, ConflictException)
    }
})
