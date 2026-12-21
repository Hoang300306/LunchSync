import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common'
import { z } from 'zod'
import { Who } from '../../common/auth'
import { dateTime, deepLink, found, ok, requireState, text, uuid } from '../../common/http'
import { Database, type Queryable } from '../../common/persistence'
import { Realtime } from '../../subsystems/realtime'
import { host, member } from '../session/room-store'
import { transition } from '../session/state'
import { finishPoll, revealRoll, ROLL_HISTORY_LIMIT } from './poll.service'

@Controller()
export class DecisionController {
  constructor(
    private db: Database,
    private events: Realtime,
  ) {}
  @Get('dishes')
  dishes(@Who() _guest: string) {
    return this.db.query(
      'SELECT dish_id AS id,name,category FROM dish_catalog WHERE is_active ORDER BY category,name',
    )
  }
  @Post('rooms/:id/roll')
  async roll(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const data = z
      .object({
        category: z.string().max(50).optional(),
        categories: z.array(z.string().max(50)).max(50).optional(),
      })
      .parse(body ?? {})
    const categories = data.categories?.length ? [...new Set(data.categories)] : data.category ? [data.category] : null
    const dish = await this.db.transaction(async (tx) => {
      const r = await member(tx, id, guest, true)
      requireState(['DRAFT', 'DECIDING', 'ORDERING'].includes(r.state))
      const [dish] = await tx.query(
        `SELECT dish_id AS id,name,category FROM dish_catalog
        WHERE is_active AND ($1::text[] IS NULL OR category = ANY($1::text[])) ORDER BY random() LIMIT 1`,
        [categories],
      )
      requireState(dish, 'Chưa có món thuộc nhóm này.')
      await tx.query('UPDATE room SET rolled_dish_id=$2 WHERE room_id=$1', [id, dish.id])
      // Pending until the roller finishes or skips the reel: the room stays on the previous dish.
      const [pending] = await tx.query(
        'INSERT INTO roll_history(room_id, participant_id, dish_id) VALUES ($1,$2,$3) RETURNING roll_id',
        [id, r.participant_id, dish.id],
      )
      return { ...dish, rollId: pending.roll_id as string }
    })
    return dish
  }
  @Post('rooms/:id/roll/reveal')
  async reveal(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const { rollId } = z.object({ rollId: uuid }).parse(body ?? {})
    const revealed = await this.db.transaction(async (tx) => {
      const r = await member(tx, id, guest, true)
      const [roll] = await tx.query('SELECT participant_id FROM roll_history WHERE roll_id=$1 AND room_id=$2', [
        uuid.parse(rollId),
        id,
      ])
      requireState(roll && roll.participant_id === r.participant_id, 'Lượt quay không thuộc về bạn.')
      return revealRoll(tx, id, uuid.parse(rollId))
    })
    if (revealed) this.events.room(id, 'decision.rolled')
    return ok
  }
  @Get('rooms/:id/rolls')
  async rolls(@Param('id') id: string, @Who() guest: string) {
    await member(this.db, id, guest)
    return this.db.query(
      `SELECT h.roll_id AS id, h.dish_id AS "dishId", d.name AS "dishName", d.category,
        h.participant_id AS "participantId", p.display_name AS "displayName",
        h.roll_number AS "rollNumber", h.created_at AS "createdAt"
      FROM roll_history h
      JOIN dish_catalog d ON d.dish_id = h.dish_id
      JOIN participant p ON p.room_id = h.room_id AND p.participant_id = h.participant_id
      WHERE h.room_id = $1 AND h.revealed_at IS NOT NULL
      ORDER BY h.roll_number DESC
      LIMIT $2`,
      [id, ROLL_HISTORY_LIMIT],
    )
  }
  @Post('rooms/:id/roll/accept')
  async accept(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const { dishId } = z.object({ dishId: uuid }).parse(body)
    await this.db.transaction(async (tx) => {
      const r = await host(tx, id, guest)
      requireState(
        ['DRAFT', 'ORDERING'].includes(r.state) && r.rolled_dish_id === dishId,
        'Lượt quay đã thay đổi hoặc đang bình chọn.',
      )
      await tx.query(
        'UPDATE room SET chosen_dish=(SELECT name FROM dish_catalog WHERE dish_id=$2) WHERE room_id=$1',
        [id, dishId],
      )
    })
    this.events.room(id, 'decision.rolled')
    return ok
  }
}

async function pollRoom(db: Queryable, id: string) {
  return found((await db.query('SELECT room_id FROM poll WHERE poll_id=$1', [uuid.parse(id)]))[0])
    .room_id as string
}
@Controller()
export class PollController {
  constructor(
    private db: Database,
    private events: Realtime,
  ) {}
  @Post('rooms/:id/polls')
  async create(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const data = z
      .object({
        candidates: z
          .array(z.object({ restaurantName: text(150), deepLink }))
          .min(2)
          .max(50),
        votingDeadline: dateTime,
      })
      .parse(body)
    requireState(
      new Set(data.candidates.map((c) => c.restaurantName.toLowerCase())).size === data.candidates.length,
      'Các quán phải khác nhau.',
    )
    await this.db.transaction(async (tx) => {
      const r = await host(tx, id, guest)
      requireState(r.state === 'DRAFT')
      requireState(
        data.votingDeadline.getTime() > Date.now() && data.votingDeadline < r.cut_off_time,
        'Bình chọn phải kết thúc sau hiện tại và trước hạn đặt món.',
      )
      const [poll] = await tx.query(`INSERT INTO poll(room_id,voting_deadline) VALUES($1,$2) RETURNING poll_id`, [
        id,
        data.votingDeadline,
      ])
      for (const c of data.candidates) {
        await tx.query('INSERT INTO poll_option(poll_id,restaurant_name,deep_link) VALUES ($1,$2,$3)', [
          poll.poll_id,
          c.restaurantName,
          c.deepLink,
        ])
      }
      await transition(tx, r, 'DECIDING', r.participant_id, 'START_POLL')
    })
    this.events.room(id, 'room.stateChanged')
    return ok
  }
  @Put('polls/:id/vote')
  async vote(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const { optionId } = z.object({ optionId: uuid }).parse(body)
    const roomId = await pollRoom(this.db, id)
    await this.db.transaction(async (tx) => {
      const r = await member(tx, roomId, guest, true)
      requireState(r.state === 'DECIDING', 'Bình chọn đã kết thúc.')
      const votes = await tx.query(
        `INSERT INTO vote(poll_id,option_id,participant_id)
        SELECT p.poll_id,o.option_id,$3 FROM poll p JOIN poll_option o USING(poll_id)
        WHERE p.poll_id=$1 AND o.option_id=$2 AND p.state='OPEN' AND p.voting_deadline>clock_timestamp()
        ON CONFLICT(poll_id,participant_id) DO UPDATE SET option_id=excluded.option_id,voted_at=clock_timestamp() RETURNING vote_id`,
        [id, optionId, r.participant_id],
      )
      requireState(votes.length, 'Đã hết hạn hoặc lựa chọn không hợp lệ.')
    })
    this.events.room(roomId, 'poll.tallyUpdated')
    return ok
  }
  @Post('polls/:id/close')
  async close(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const { mode, optionId } = z
      .object({ mode: z.enum(['RANDOM', 'HOST_CHOICE']).default('RANDOM'), optionId: uuid.optional() })
      .parse(body ?? {})
    const roomId = await pollRoom(this.db, id)
    await this.db.transaction(async (tx) => {
      const r = await host(tx, roomId, guest)
      requireState(r.state === 'DECIDING')
      await finishPoll(tx, roomId, r.participant_id, mode === 'HOST_CHOICE' ? uuid.parse(optionId) : undefined)
    })
    this.events.room(roomId, 'poll.closed')
    this.events.room(roomId, 'room.stateChanged')
    return ok
  }
}
