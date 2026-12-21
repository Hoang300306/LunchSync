import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import { schedule, type ScheduledTask } from 'node-cron'
import { Database } from '../../common/persistence'
import { finishPoll, revealRoll } from '../../modules/decision/poll.service'
import { transition } from '../../modules/session/state'
import { Realtime } from '../realtime'

@Injectable()
export class SessionScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private task?: ScheduledTask
  private running?: Promise<void>
  private readonly log = new Logger(SessionScheduler.name)
  constructor(
    private db: Database,
    private events: Realtime,
  ) {}

  async onApplicationBootstrap() {
    await this.recoverOnStartup()
    this.task = schedule(
      '* * * * * *',
      async () => {
        try {
          await this.recoverOnStartup()
        } catch (error) {
          this.log.error(error)
        }
      },
      { noOverlap: true },
    )
  }
  async onModuleDestroy() {
    await this.task?.destroy()
    await this.running
  }
  recoverOnStartup() {
    if (!this.running)
      this.running = this.sweep().finally(() => {
        this.running = undefined
      })
    return this.running
  }
  // Re-read persisted deadlines instead of depending on process-local timers.
  private async sweep() {
    const due = await this.db.query(`SELECT r.room_id FROM room r LEFT JOIN poll p USING(room_id)
      WHERE (r.state='ORDERING' AND r.cut_off_time<=now()) OR
        (r.state='DECIDING' AND p.state='OPEN' AND p.voting_deadline<=now())`)
    for (const { room_id: id } of due) {
      const changes = await this.db.transaction(async (tx) => {
        const [r] = await tx.query('SELECT room_id,state,cut_off_time FROM room WHERE room_id=$1 FOR UPDATE', [id])
        let pollClosed = false,
          locked = false
        if (r.state === 'DECIDING') {
          const polls = await tx.query(
            "SELECT 1 FROM poll WHERE room_id=$1 AND state='OPEN' AND voting_deadline<=clock_timestamp()",
            [id],
          )
          if (polls.length) {
            await finishPoll(tx, id, null)
            r.state = 'ORDERING'
            pollClosed = true
          }
        }
        if (r.state === 'ORDERING' && r.cut_off_time.getTime() <= Date.now()) {
          await transition(tx, r, 'LOCKED', null, 'AUTO_LOCK')
          locked = true
        }
        return { pollClosed, locked }
      })
      if (changes.pollClosed) this.events.room(id, 'poll.closed')
      if (changes.pollClosed || changes.locked) this.events.room(id, 'room.stateChanged')
    }
    await this.revealStaleRolls()
    await this.remind()
  }

  // A roller who closes the tab mid-spin must not keep the result hidden forever.
  private async revealStaleRolls() {
    const stale = await this.db.query(
      "SELECT roll_id, room_id FROM roll_history WHERE revealed_at IS NULL AND created_at < now() - interval '30 seconds'",
    )
    for (const { roll_id: rollId, room_id: roomId } of stale) {
      const revealed = await this.db.transaction(async (tx) => {
        await tx.query('SELECT room_id FROM room WHERE room_id=$1 FOR UPDATE', [roomId])
        return revealRoll(tx, roomId, rollId)
      })
      if (revealed) this.events.room(roomId, 'decision.rolled')
    }
  }

  async remind() {
    const interval = Number(process.env.REMINDER_MINUTES ?? 30)
    if (!Number.isFinite(interval) || interval <= 0) return
    const due = await this.db.query(
      `UPDATE payment p SET last_reminded_at=clock_timestamp()
      FROM room r,settlement s WHERE r.room_id=p.room_id AND s.room_id=p.room_id
      AND r.state='SETTLING' AND NOT p.is_waived AND p.status IN ('UNPAID','DISPUTED')
      AND coalesce(p.last_reminded_at,s.created_at)<=now() - $1::int * interval '1 minute'
      RETURNING p.participant_id,p.room_id,p.amount_due::text AS amount`,
      [Math.max(1, Math.round(interval))],
    )
    for (const row of due)
      this.events.privateEvent(row.participant_id, 'payment.reminder', {
        roomId: row.room_id,
        amountDue: row.amount,
        link: '/rooms/' + row.room_id + '/my-payment',
      })
    return due.length
  }
}
