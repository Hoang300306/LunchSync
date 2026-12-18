import { Body, Controller, Get, NotFoundException, Param, Post, Req, Res } from '@nestjs/common'
import { randomInt } from 'node:crypto'
import { z } from 'zod'
import type { Response } from 'express'
import { defaultPolicy } from '@lunchsync/contracts'
import { Database } from '../../common/persistence'
import { type GuestRequest, Who, setCookie, useGuest } from '../../common/auth'
import { dateTime, policySchema, requireState, text } from '../../common/http'
import { Realtime } from '../../subsystems/realtime'
import { listRooms, readRoom, savePolicy } from './room-store'

const displayName = text(50).optional()
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makePin = () => Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')

@Controller()
export class RoomController {
  constructor(
    private db: Database,
    private events: Realtime,
  ) {}

  @Get('health')
  async health() {
    await this.db.query('SELECT 1')
    return { ok: true }
  }
  @Get('me')
  async me(@Req() req: GuestRequest) {
    return { guest: req.guest, rooms: req.guest ? await listRooms(this.db, req.guest.id, false) : [] }
  }
  @Get('rooms/:id')
  get(@Param('id') id: string, @Who() guestId: string) {
    return readRoom(this.db, id, guestId)
  }
  @Post('rooms')
  async create(@Body() body: unknown, @Req() req: GuestRequest, @Res({ passthrough: true }) res: Response) {
    const data = z
      .object({ name: text(100), displayName, cutOffTime: dateTime, policy: policySchema.optional() })
      .parse(body)
    const origin = process.env.PUBLIC_ORIGIN || req.protocol + '://' + req.get('host')
    const { id, guest, token } = await this.db.transaction(async (tx) => {
      requireState(data.cutOffTime.getTime() > Date.now(), 'Hạn chốt phải ở tương lai.')
      const user = await useGuest(tx, req.guest, data.displayName)
      let id: string | undefined
      for (let i = 0; i < 6 && !id; i++) {
        const pin = makePin()
        const [created] = await tx.query(
          `INSERT INTO room(name,pin,url,cut_off_time,host_guest_id)
          VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING room_id`,
          [data.name, pin, origin + '/join/' + pin, data.cutOffTime, user.guest.id],
        )
        id = created?.room_id
      }
      requireState(id, 'Không thể cấp mã phòng. Vui lòng thử lại.')
      await savePolicy(tx, id, data.policy ?? defaultPolicy)
      const [actor] = await tx.query(
        'INSERT INTO participant(room_id,guest_id,display_name,is_host) VALUES($1,$2,$3,true) RETURNING participant_id',
        [id, user.guest.id, data.displayName ?? user.guest.displayName],
      )
      await tx.query(
        "INSERT INTO room_log(room_id,actor_participant_id,action,new_state) VALUES($1,$2,'CREATE','DRAFT')",
        [id, actor.participant_id],
      )
      return { ...user, id }
    })
    setCookie(res, token)
    return readRoom(this.db, id, guest.id)
  }

  @Post('rooms/join')
  async join(@Body() body: unknown, @Req() req: GuestRequest, @Res({ passthrough: true }) res: Response) {
    const data = z
      .object({
        pin: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z0-9]{6}$/),
        displayName,
      })
      .parse(body)
    const result = await this.db.transaction(async (tx) => {
      const [room] = await tx.query(
        "SELECT room_id FROM room WHERE pin=$1 AND state NOT IN ('CLOSED','CANCELLED') FOR UPDATE",
        [data.pin],
      )
      if (!room) throw new NotFoundException('Mã phòng không đúng hoặc đã hết hạn.')
      const user = await useGuest(tx, req.guest, data.displayName)
      const added = await tx.query(
        `INSERT INTO participant(room_id,guest_id,display_name) VALUES($1,$2,$3)
        ON CONFLICT(room_id,guest_id) DO NOTHING RETURNING participant_id`,
        [room.room_id, user.guest.id, data.displayName ?? user.guest.displayName],
      )
      return { ...user, id: room.room_id, joined: added.length > 0 }
    })
    setCookie(res, result.token)
    if (result.joined) this.events.room(result.id, 'room.participantJoined')
    return readRoom(this.db, result.id, result.guest.id)
  }
}
