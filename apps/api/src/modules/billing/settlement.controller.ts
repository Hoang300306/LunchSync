import { Body, Controller, Get, Param, Post, UnprocessableEntityException } from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { Breakdown, Policy, Receipt } from '@lunchsync/contracts'
import { Who } from '../../common/auth'
import { money, policySchema, requireState } from '../../common/http'
import { Database, type Queryable } from '../../common/persistence'
import { calculateSplit } from '../../domain/split'
import { Realtime } from '../../subsystems/realtime'
import { getOrders } from '../order/order.service'
import { host, member, participants, policyFor } from '../session/room-store'
import { transition } from '../session/state'

const receiptSchema = z.object({ tFood: money, fShip: money, vApp: money, policy: policySchema.optional() })

async function compute(
  db: Queryable,
  id: string,
  receipt: Receipt,
  policy: Policy,
  hostId: string,
): Promise<Breakdown> {
  const { subtotals } = await getOrders(db, id)
  try {
    return { ...receipt, policy, ...calculateSplit(subtotals, receipt, policy, hostId) }
  } catch (err) {
    throw new UnprocessableEntityException(err instanceof Error ? err.message : 'Không thể tính hóa đơn.')
  }
}
@Controller('rooms/:id')
export class SettlementController {
  constructor(
    private db: Database,
    private events: Realtime,
  ) {}
  @Post('settlement')
  async create(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    const { policy: override, ...receipt } = receiptSchema.parse(body)
    const result = await this.db.transaction(async (tx) => {
      const r = await host(tx, id, guest)
      requireState(r.state === 'LOCKED', 'Chỉ nhập hóa đơn khi đã khóa phòng và chưa quyết toán.')
      const policy = override ?? (await policyFor(tx, id))
      const bill = await compute(tx, id, receipt, policy, r.participant_id)
      const payers = bill.shares.filter((s) => s.participantId !== r.participant_id && BigInt(s.amountDue) > 0n)
      const snapshot = { ...policy, algorithm: 1 }
      await tx.query(
        `INSERT INTO settlement(room_id,t_food,f_ship,v_app,receipt_total,r_host,policy_snapshot)
        VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [id, bill.tFood, bill.fShip, bill.vApp, bill.receiptTotal, bill.rHost, JSON.stringify(snapshot)],
      )
      for (const payer of payers) {
        const reference = 'LS' + randomBytes(8).toString('hex').toUpperCase()
        await tx.query('INSERT INTO payment(room_id,participant_id,amount_due,transfer_ref) VALUES($1,$2,$3,$4)', [
          id,
          payer.participantId,
          payer.amountDue,
          reference,
        ])
      }
      await transition(tx, r, 'SETTLING', r.participant_id, 'SETTLE')
      if (!payers.length) await transition(tx, r, 'CLOSED', null, 'AUTO_CLOSE')
      return bill
    })
    this.events.room(id, 'settlement.breakdownReady')
    this.events.room(id, 'room.stateChanged')
    return result
  }

  @Get(['breakdown', 'bill-export'])
  async breakdown(@Param('id') id: string, @Who() guest: string) {
    const r = await member(this.db, id, guest)
    requireState(['SETTLING', 'CLOSED'].includes(r.state), 'Chưa có bảng chia tiền.')
    const [s] = await this.db.query('SELECT * FROM settlement WHERE room_id=$1', [id])
    const policy = policySchema.parse(s.policy_snapshot)
    const hostId = (await participants(this.db, id)).find((p) => p.isHost)!.id
    const bill = await compute(this.db, id, { tFood: s.t_food, fShip: s.f_ship, vApp: s.v_app }, policy, hostId)
    requireState(
      bill.rHost === s.r_host && bill.receiptTotal === s.receipt_total,
      'Bảng chia không khớp hóa đơn đã lưu.',
    )
    return bill
  }
}
