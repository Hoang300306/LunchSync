import { type RoomState, type PaymentStatus } from '@lunchsync/contracts'
import type { Queryable } from '../../common/persistence'
import { requireState } from '../../common/http'

export const roomEdges: Record<RoomState, RoomState[]> = {
  DRAFT: ['ORDERING', 'DECIDING', 'CANCELLED'],
  DECIDING: ['ORDERING', 'CANCELLED'],
  ORDERING: ['LOCKED', 'CANCELLED'],
  LOCKED: ['ORDERING', 'SETTLING', 'CANCELLED'],
  SETTLING: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
}
export const paymentEdges: Record<PaymentStatus, PaymentStatus[]> = {
  UNPAID: ['REPORTED_PAID'],
  REPORTED_PAID: ['RECONCILED', 'DISPUTED'],
  DISPUTED: ['REPORTED_PAID'],
  RECONCILED: [],
}
export function checkPayment(from: PaymentStatus, to: PaymentStatus) {
  requireState(paymentEdges[from].includes(to), 'Không thể đổi trạng thái khoản thanh toán này.')
}

export async function transition(
  tx: Queryable,
  room: { room_id: string; state: RoomState },
  next: RoomState,
  actor: string | null,
  action: string,
) {
  requireState(roomEdges[room.state].includes(next))
  const rows = await tx.query(
    `UPDATE room SET state=$2::varchar, closed_at=CASE WHEN $2::varchar IN ('CANCELLED','CLOSED') THEN clock_timestamp() ELSE NULL END
    WHERE room_id=$1 AND state=$3 RETURNING room_id`,
    [room.room_id, next, room.state],
  )
  requireState(rows.length === 1)
  await tx.query(
    `INSERT INTO room_log(room_id,actor_participant_id,action,old_state,new_state) VALUES ($1,$2,$3,$4,$5)`,
    [room.room_id, actor, action, room.state, next],
  )
  room.state = next
}
