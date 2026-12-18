import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common'
import { z } from 'zod'
import { Database } from '../../common/persistence'
import { Who } from '../../common/auth'
import { found, money, ok, requireAccess, requireState, text, uuid } from '../../common/http'
import { Realtime } from '../../subsystems/realtime'
import { host, member, participants, type Membership } from '../session/room-store'
import { getOrders, summary } from './order.service'

const itemSchema = z
  .object({
    name: text(150),
    quantity: z.number().int().min(1).max(2147483647),
    unitPrice: money,
    note: z.string().trim().max(255).default(''),
    sharedIds: z.array(uuid).default([]),
    isShared: z.boolean().optional(),
  })
  .refine(
    (item) =>
      new Set(item.sharedIds).size === item.sharedIds.length &&
      (item.isShared === undefined || item.isShared === !!item.sharedIds.length) &&
      BigInt(item.quantity) * BigInt(item.unitPrice) <= 9223372036854775807n,
    {
      when: (ctx) =>
        z.object({ quantity: z.number().int(), unitPrice: money, sharedIds: z.array(uuid) }).safeParse(ctx.value)
          .success,
    },
  )

export function canEdit(room: Pick<Membership, 'state' | 'cut_off_time'>, now: number) {
  return room.state === 'ORDERING' && now < room.cut_off_time.getTime()
}
@Controller()
export class OrderController {
  constructor(
    private db: Database,
    private events: Realtime,
  ) {}
  @Get('rooms/:id/items')
  async list(@Param('id') id: string, @Who() guest: string) {
    await member(this.db, id, guest)
    return getOrders(this.db, id)
  }
  @Get('rooms/:id/summary')
  async aggregate(@Param('id') id: string, @Who() guest: string) {
    const r = await host(this.db, id, guest, false)
    requireState(['ORDERING', 'LOCKED'].includes(r.state))
    return summary(this.db, id)
  }
  @Post('rooms/:id/items')
  create(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    return this.write(guest, { roomId: id, data: itemSchema.parse(body) })
  }
  @Put('items/:id')
  update(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    return this.write(guest, { itemId: uuid.parse(id), data: itemSchema.parse(body) })
  }
  @Delete('items/:id')
  remove(@Param('id') id: string, @Who() guest: string) {
    return this.write(guest, { itemId: uuid.parse(id) })
  }
  private async write(
    guest: string,
    input: { roomId?: string; itemId?: string; data?: z.infer<typeof itemSchema> },
  ) {
    const { data, itemId } = input
    const result = await this.db.transaction(async (tx) => {
      const roomId =
        input.roomId ??
        found((await tx.query('SELECT room_id FROM order_item WHERE item_id=$1', [itemId]))[0]).room_id
      const room = await member(tx, roomId, guest, true)
      requireState(canEdit(room, Date.now()), 'Phòng chưa mở hoặc đã hết giờ đặt món.')
      if (itemId) {
        const old = found(
          (
            await tx.query('SELECT participant_id FROM order_item WHERE item_id=$1 AND room_id=$2', [
              itemId,
              roomId,
            ])
          )[0],
        )
        requireAccess(old.participant_id === room.participant_id)
      }
      if (!data) {
        await tx.query('DELETE FROM order_item WHERE item_id=$1', [itemId])
        return { roomId, id: itemId }
      }
      if (data.sharedIds.length) {
        const ids = new Set((await participants(tx, roomId)).map((p) => p.id))
        requireAccess(data.sharedIds.every((id) => ids.has(id)))
      }
      const values = [data.name, data.quantity, data.unitPrice, data.note, !!data.sharedIds.length]
      let id = itemId
      if (id) {
        await tx.query(
          `UPDATE order_item SET name=$1,quantity=$2,unit_price=$3,note=$4,is_shared=$5,updated_at=clock_timestamp()
          WHERE item_id=$6`,
          [...values, id],
        )
        await tx.query('DELETE FROM item_share WHERE item_id=$1', [id])
      } else {
        const [item] = await tx.query(
          `INSERT INTO order_item(name,quantity,unit_price,note,is_shared,room_id,participant_id)
          VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING item_id`,
          [...values, roomId, room.participant_id],
        )
        id = item.item_id
      }
      for (const participant of data.sharedIds)
        await tx.query('INSERT INTO item_share(item_id,participant_id) VALUES($1,$2)', [id, participant])
      return { roomId, id }
    })
    this.events.room(result.roomId, 'order.listUpdated')
    return { ...ok, id: result.id }
  }
}
