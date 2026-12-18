import { Body, Controller, Param, Patch, Post } from '@nestjs/common'
import { z } from 'zod'
import { Who } from '../../common/auth'
import { dateTime, ok, policySchema, requireState } from '../../common/http'
import { Database } from '../../common/persistence'
import { Realtime } from '../../subsystems/realtime'
import { host, savePolicy } from './room-store'
import { transition } from './state'

const deadline = z.object({ cutOffTime: dateTime })

@Controller('rooms/:id')
export class SessionController {
  constructor(
    private db: Database,
    private events: Realtime,
  ) {}

  @Post('open')
  async open(@Param('id') id: string, @Who() guest: string) {
    await this.db.transaction(async (tx) => {
      const r = await host(tx, id, guest)
      requireState(
        r.state === 'DRAFT' && r.cut_off_time.getTime() > Date.now(),
        'Phòng chưa sẵn sàng hoặc cần đặt hạn mới.',
      )
      await transition(tx, r, 'ORDERING', r.participant_id, 'OPEN')
    })
    this.events.room(id, 'room.stateChanged')
    return ok
  }
  @Patch('cutoff')
  async cutoff(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const { cutOffTime } = deadline.parse(body)
    await this.db.transaction(async (tx) => {
      const r = await host(tx, id, guest)
      requireState(['DRAFT', 'DECIDING', 'ORDERING'].includes(r.state))
      requireState(
        r.state !== 'ORDERING' || r.cut_off_time.getTime() > Date.now(),
        'Đã quá giờ chốt. Hãy mở lại phòng.',
      )
      requireState(cutOffTime.getTime() > Date.now(), 'Hạn chốt phải ở tương lai.')
      const [poll] = await tx.query("SELECT voting_deadline FROM poll WHERE room_id=$1 AND state='OPEN'", [id])
      requireState(!poll || cutOffTime > poll.voting_deadline, 'Hạn chốt phải sau khi kết thúc bình chọn.')
      await tx.query('UPDATE room SET cut_off_time=$2 WHERE room_id=$1', [id, cutOffTime])
    })
    this.events.room(id, 'room.cutOffChanged')
    return ok
  }
  @Patch('split-policy')
  async policy(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const policy = policySchema.parse(body)
    await this.db.transaction(async (tx) => {
      const r = await host(tx, id, guest)
      requireState(['DRAFT', 'DECIDING', 'ORDERING', 'LOCKED'].includes(r.state))
      await savePolicy(tx, id, policy)
    })
    this.events.room(id, 'room.policyChanged')
    return ok
  }
  @Post('lock')
  lock(@Param('id') id: string, @Who() guest: string) {
    return this.change(id, guest, 'LOCK')
  }
  @Post('cancel')
  cancel(@Param('id') id: string, @Who() guest: string) {
    return this.change(id, guest, 'CANCEL')
  }
  @Post('reopen')
  reopen(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    return this.change(id, guest, 'REOPEN', deadline.parse(body).cutOffTime)
  }
  private async change(id: string, guest: string, action: 'LOCK' | 'CANCEL' | 'REOPEN', cutOff?: Date) {
    await this.db.transaction(async (tx) => {
      const r = await host(tx, id, guest)
      if (action === 'REOPEN') {
        const existing = await tx.query('SELECT 1 FROM settlement WHERE room_id=$1', [id])
        requireState(
          r.state === 'LOCKED' && !existing.length && cutOff && cutOff.getTime() > Date.now(),
          'Cần phòng đã khóa, chưa quyết toán và hạn mới ở tương lai.',
        )
        await tx.query('UPDATE room SET cut_off_time=$2 WHERE room_id=$1', [id, cutOff])
      }
      if (action === 'CANCEL')
        await tx.query("UPDATE poll SET state='CLOSED' WHERE room_id=$1 AND state='OPEN'", [id])
      await transition(
        tx,
        r,
        action === 'REOPEN' ? 'ORDERING' : action === 'LOCK' ? 'LOCKED' : 'CANCELLED',
        r.participant_id,
        action,
      )
    })
    this.events.room(id, 'room.stateChanged')
    return ok
  }
  @Post('close')
  async close(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const { waive } = z.object({ waive: z.boolean().default(false) }).parse(body ?? {})
    await this.db.transaction(async (tx) => {
      const r = await host(tx, id, guest)
      requireState(r.state === 'SETTLING')
      const outstanding = await tx.query("SELECT 1 FROM payment WHERE room_id=$1 AND status<>'RECONCILED'", [id])
      requireState(!outstanding.length || waive, 'Còn khoản chưa đối soát. Vui lòng xác nhận miễn trước khi đóng.')
      if (outstanding.length)
        await tx.query("UPDATE payment SET is_waived=true WHERE room_id=$1 AND status<>'RECONCILED'", [id])
      await transition(tx, r, 'CLOSED', r.participant_id, outstanding.length ? 'CLOSE_WAIVE' : 'CLOSE')
    })
    this.events.room(id, 'room.stateChanged')
    return ok
  }
}
