import type { OrderItem, OrderList, Summary } from '@lunchsync/contracts'
import type { Queryable } from '../../common/persistence'
import { splitItem } from '../../domain/split'
import { participants } from '../session/room-store'
import { requireState } from '../../common/http'

export async function getOrders(db: Queryable, id: string): Promise<OrderList> {
  const members = await participants(db, id)
  const items = await db.query<OrderItem>(
    `SELECT i.item_id AS id, i.participant_id AS "participantId", i.name, i.quantity,
    i.unit_price::text AS "unitPrice", COALESCE(i.note,'') AS note,
    ARRAY(SELECT s.participant_id FROM item_share s JOIN participant p USING(participant_id)
          WHERE s.item_id=i.item_id ORDER BY p.joined_at,p.participant_id) AS "sharedIds"
    FROM order_item i WHERE i.room_id=$1 ORDER BY i.created_at,i.item_id`,
    [id],
  )
  const totals: Record<string, bigint> = Object.fromEntries(members.map((p) => [p.id, 0n]))
  let total = 0n
  for (const item of items) {
    const line = BigInt(item.unitPrice) * BigInt(item.quantity)
    total += line
    const parts = splitItem(line, item.sharedIds.length ? item.sharedIds : [item.participantId])
    for (const [who, value] of Object.entries(parts)) totals[who] = (totals[who] ?? 0n) + value
  }
  return {
    items,
    subtotals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, String(v)])),
    total: String(total),
  }
}

export async function summary(db: Queryable, id: string): Promise<Summary> {
  const { items, total } = await getOrders(db, id)
  requireState(items.length, 'Chưa có món để tổng hợp.')
  const people = await participants(db, id)
  const groups = new Map<string, Summary['lines'][number]>()
  const owners = new Set<string>()
  for (const i of items) {
    const key = JSON.stringify([i.name, i.note])
    const line = groups.get(key) ?? { name: i.name, note: i.note, quantity: 0, total: '0', owners: [] as string[] }
    line.quantity += i.quantity
    line.total = String(BigInt(line.total) + BigInt(i.quantity) * BigInt(i.unitPrice))
    line.owners.push((people.find((p) => p.id === i.participantId)?.displayName ?? '') + ' × ' + i.quantity)
    for (const who of i.sharedIds.length ? i.sharedIds : [i.participantId]) owners.add(who)
    groups.set(key, line)
  }
  return { lines: Array.from(groups.values()), total, people: owners.size }
}
