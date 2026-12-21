import type { Participant, Policy, Poll, Room, RoomState, RoomSummary } from '@lunchsync/contracts'
import type { Queryable } from '../../common/persistence'
import { requireAccess, uuid } from '../../common/http'

export interface Membership {
  room_id: string
  state: RoomState
  cut_off_time: Date
  host_guest_id: string
  participant_id: string
  is_host: boolean
  rolled_dish_id: string | null
}

export async function member(db: Queryable, roomId: string, guestId: string, lock = false) {
  const [row] = await db.query<Membership>(
    `SELECT r.room_id,r.state,r.cut_off_time,r.host_guest_id,r.rolled_dish_id,p.is_host,p.participant_id
    FROM room r JOIN participant p USING(room_id)
    WHERE r.room_id=$1 AND p.guest_id=$2 ` + (lock ? 'FOR UPDATE OF r' : ''),
    [uuid.parse(roomId), guestId],
  )
  requireAccess(row)
  return row
}
export async function host(db: Queryable, roomId: string, guestId: string, lock = true) {
  const room = await member(db, roomId, guestId, lock)
  requireAccess(room.is_host)
  return room
}
export async function policyFor(db: Queryable, id: string): Promise<Policy> {
  const [policy] = await db.query<Policy>(
    `SELECT shipping_mode AS "shippingMode",voucher_mode AS "voucherMode",
    rounding_enabled AS "roundingEnabled",rounding_unit AS "roundingUnit" FROM split_policy WHERE room_id=$1`,
    [id],
  )
  return policy
}
export async function savePolicy(db: Queryable, id: string, p: Policy) {
  await db.query(
    `INSERT INTO split_policy(room_id,shipping_mode,voucher_mode,rounding_enabled,rounding_unit)
    VALUES ($1,$2,$3,$4,$5) ON CONFLICT(room_id) DO UPDATE SET shipping_mode=$2,voucher_mode=$3,rounding_enabled=$4,rounding_unit=$5`,
    [id, p.shippingMode, p.voucherMode, p.roundingEnabled, p.roundingUnit],
  )
}
export function participants(db: Queryable, id: string) {
  return db.query<Participant>(
    `SELECT participant_id AS id,display_name AS "displayName",is_host AS "isHost"
    FROM participant WHERE room_id=$1 ORDER BY joined_at,participant_id`,
    [id],
  )
}
export async function pollFor(db: Queryable, id: string, participantId: string): Promise<Poll | null> {
  const [poll] = await db.query(
    `SELECT p.poll_id AS id,p.state,p.voting_deadline AS "votingDeadline",
    p.winner_option_id AS "winnerOptionId",v.option_id AS "myVote" FROM poll p
    LEFT JOIN vote v ON p.poll_id=v.poll_id AND v.participant_id=$2 WHERE p.room_id=$1`,
    [id, participantId],
  )
  if (!poll) return null
  const options = await db.query(
    `SELECT o.option_id AS id,o.restaurant_name AS "restaurantName",o.deep_link AS "deepLink",
    count(v.vote_id)::int AS votes FROM poll_option o LEFT JOIN vote v USING(option_id)
    WHERE o.poll_id=$1 GROUP BY o.option_id ORDER BY o.restaurant_name,o.option_id`,
    [poll.id],
  )
  return { ...poll, options }
}
export async function readRoom(db: Queryable, id: string, guestId: string): Promise<Room> {
  const access = await member(db, id, guestId)
  // While a roll is still spinning, the room keeps showing the previous revealed dish.
  const [info] = await db.query(
    `SELECT r.room_id AS id,r.name,r.state,r.pin,r.url,r.cut_off_time AS "cutOffTime",
    r.restaurant_name AS "restaurantName", r.restaurant_link AS "restaurantLink",r.chosen_dish AS "chosenDish",
    CASE WHEN d.dish_id IS NULL THEN NULL ELSE json_build_object('id',d.dish_id,'name',d.name,'category',d.category) END AS "rolledDish"
    FROM room r
    LEFT JOIN LATERAL (
      SELECT CASE
        WHEN EXISTS (SELECT 1 FROM roll_history h WHERE h.room_id = r.room_id AND h.revealed_at IS NULL)
        THEN (SELECT h2.dish_id FROM roll_history h2 WHERE h2.room_id = r.room_id AND h2.revealed_at IS NOT NULL
          ORDER BY h2.roll_number DESC LIMIT 1)
        ELSE r.rolled_dish_id
      END AS dish_id
    ) shown ON true
    LEFT JOIN dish_catalog d ON d.dish_id = shown.dish_id
    WHERE r.room_id=$1`,
    [id],
  )
  const members = await participants(db, id)
  const me = members.find((p) => p.id === access.participant_id)!
  const policy = await policyFor(db, id)
  const poll = await pollFor(db, id, me.id)
  if (['CLOSED', 'CANCELLED'].includes(info.state)) {
    info.pin = ''
    info.url = ''
  }
  return { ...info, policy, poll, participants: members, me, serverTime: new Date().toISOString() }
}
export function listRooms(db: Queryable, guestId: string, closed: boolean) {
  return db.query<RoomSummary>(
    `SELECT r.room_id AS id,r.name,r.state,r.restaurant_name AS "restaurantName",
    r.closed_at AS "closedAt", r.cut_off_time AS "cutOffTime",
    CASE WHEN p.is_host THEN (s.receipt_total - COALESCE((SELECT SUM(m.amount_due) FROM payment m WHERE m.room_id=r.room_id),0))::text
      WHEN s.room_id IS NOT NULL THEN COALESCE(pay.amount_due,0)::text ELSE NULL END AS amount
    FROM participant p JOIN room r USING(room_id) LEFT JOIN settlement s USING(room_id)
    LEFT JOIN payment pay ON pay.room_id=r.room_id AND pay.participant_id=p.participant_id
    WHERE p.guest_id=$1 AND ` +
      (closed
        ? "r.state='CLOSED' ORDER BY r.closed_at DESC"
        : "r.state NOT IN ('CLOSED','CANCELLED') ORDER BY r.created_at DESC"),
    [guestId],
  )
}
