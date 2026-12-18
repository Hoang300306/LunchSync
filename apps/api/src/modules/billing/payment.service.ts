import type { Payment, PaymentStatus, Profile } from '@lunchsync/contracts'
import { found, requireAccess, requireState, uuid } from '../../common/http'
import type { Queryable } from '../../common/persistence'
import { member } from '../session/room-store'
import { checkPayment, transition } from '../session/state'

export const paymentFields = `SELECT p.payment_id AS id,p.participant_id AS "participantId",p.amount_due::text AS "amountDue",
  p.status,p.transfer_ref AS "transferRef",p.reported_at AS "reportedAt",p.confirmed_at AS "confirmedAt",p.reject_reason AS "rejectReason",
  p.is_waived AS "isWaived",(SELECT a.history_id FROM payment_history h LEFT JOIN payment_receipt a USING(history_id)
    WHERE h.payment_id=p.payment_id AND h.to_status='REPORTED_PAID' ORDER BY h.changed_at DESC LIMIT 1) AS "receiptId" FROM payment p `

export async function profileFor(tx: Queryable, guestId: string): Promise<Profile | null> {
  const [row] = await tx.query<Profile>(
    `SELECT bank_bin AS "bankBin",account_number AS "accountNumber",account_name AS "accountName"
    FROM payment_profile WHERE guest_id=$1`,
    [guestId],
  )
  return row ?? null
}
export async function privatePayment(tx: Queryable, id: string, guest: string): Promise<Payment> {
  const [payment] = await tx.query<Payment>(
    paymentFields +
      `JOIN participant u ON p.room_id=u.room_id
    WHERE p.payment_id=$1 AND u.guest_id=$2 AND (u.is_host OR u.participant_id=p.participant_id)`,
    [uuid.parse(id), guest],
  )
  requireAccess(payment)
  return payment
}

export async function changePayment(
  tx: Queryable,
  id: string,
  guest: string,
  target: PaymentStatus,
  reason?: string,
  image?: Buffer,
) {
  const roomId = found(
    (await tx.query('SELECT room_id FROM payment WHERE payment_id=$1', [uuid.parse(id)]))[0],
  ).room_id
  const room = await member(tx, roomId, guest, true)
  const [p] = await tx.query('SELECT participant_id,status FROM payment WHERE payment_id=$1 FOR UPDATE', [id])
  const report = target === 'REPORTED_PAID'
  requireAccess(report ? p.participant_id === room.participant_id : room.is_host)
  requireState(room.state === 'SETTLING')
  checkPayment(p.status, target)
  await tx.query(
    `UPDATE payment SET status=$2::varchar,reject_reason=$3,
    reported_at=CASE WHEN $2::varchar='REPORTED_PAID' THEN clock_timestamp() ELSE reported_at END,
    confirmed_at=CASE WHEN $2::varchar='RECONCILED' THEN clock_timestamp() ELSE NULL END
    WHERE payment_id=$1`,
    [id, target, reason ?? null],
  )
  const [history] = await tx.query(
    `INSERT INTO payment_history(payment_id,from_status,to_status,reason,changed_by,changed_at)
    VALUES ($1,$2,$3,$4,$5,clock_timestamp()) RETURNING history_id`,
    [id, p.status, target, reason ?? null, room.participant_id],
  )
  if (image)
    await tx.query('INSERT INTO payment_receipt(history_id,image) VALUES($1,$2)', [history.history_id, image])
  let closed = false
  if (target === 'RECONCILED') {
    const remaining = await tx.query("SELECT 1 FROM payment WHERE room_id=$1 AND status<>'RECONCILED' LIMIT 1", [
      roomId,
    ])
    if (!remaining.length) {
      await transition(tx, room, 'CLOSED', null, 'AUTO_CLOSE')
      closed = true
    }
  }
  const [owner] = await tx.query('SELECT participant_id FROM participant WHERE room_id=$1 AND is_host', [roomId])
  return { roomId, hostId: owner.participant_id, payerId: p.participant_id, closed }
}
