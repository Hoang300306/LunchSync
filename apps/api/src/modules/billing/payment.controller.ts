import {
  Body,
  Controller,
  Get,
  Injectable,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UnprocessableEntityException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import type { Response } from 'express'
import { FileInterceptor } from '@nestjs/platform-express'
import type { MyPayment, Payment, PaymentStatus } from '@lunchsync/contracts'
import sharp from 'sharp'
import { z } from 'zod'
import { Who } from '../../common/auth'
import { Database } from '../../common/persistence'
import { found, ok, requireState, text, uuid } from '../../common/http'
import { generateVietQR } from '../../subsystems/qr'
import { Realtime } from '../../subsystems/realtime'
import { host, member } from '../session/room-store'
import { changePayment, paymentFields, privatePayment, profileFor } from './payment.service'

const profileSchema = z.object({
  bankBin: z.string().regex(/^\d{6}$/),
  accountNumber: z.string().regex(/^\d{1,19}$/),
  accountName: text(100),
})

// Decode the bytes, constrain pixels and re-encode. Never serve the uploaded file or its metadata.
async function receiptImage(bytes: Buffer) {
  try {
    const source = sharp(bytes, { limitInputPixels: 24000000, failOn: 'error' })
    const meta = await source.metadata()
    if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '') || (meta.pages ?? 1) > 1) throw new Error()
    return await source
      .rotate()
      .resize({ width: 1800, height: 2400, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toBuffer()
  } catch {
    throw new UnprocessableEntityException('Ảnh không hợp lệ. Hãy chọn ảnh JPEG, PNG hoặc WebP tối đa 5 MB.')
  }
}

@Injectable()
export class PaymentActions {
  constructor(
    private db: Database,
    private events: Realtime,
  ) {}
  async change(id: string, guest: string, status: PaymentStatus, reason?: string, image?: Buffer) {
    const result = await this.db.transaction((tx) => changePayment(tx, id, guest, status, reason, image))
    const { roomId, hostId, payerId, closed } = result
    for (const who of [hostId, payerId])
      this.events.privateEvent(who, 'payment.statusChanged', { roomId, paymentId: id, status })
    if (closed) this.events.room(roomId, 'room.stateChanged')
    return ok
  }
}
@Controller()
export class PaymentController {
  constructor(
    private db: Database,
    private events: Realtime,
    private actions: PaymentActions,
  ) {}
  @Get('me/payment-profile')
  async profile(@Query('roomId') roomId: string, @Who() guest: string, @Res() res: Response) {
    await host(this.db, roomId, guest, false)
    const profile = await profileFor(this.db, guest)
    res.json(
      profile
        ? {
            ...profile,
            accountNumber: '••••' + (profile.accountNumber.length > 4 ? profile.accountNumber.slice(-4) : ''),
          }
        : null,
    )
  }
  @Put('me/payment-profile')
  async save(@Query('roomId') roomId: string, @Who() guest: string, @Body() body: unknown) {
    const p = profileSchema.parse(body)
    await host(this.db, roomId, guest, false)
    await this.db.query(
      `INSERT INTO payment_profile(guest_id,bank_bin,account_number,account_name)
      VALUES($1,$2,$3,$4) ON CONFLICT(guest_id) DO UPDATE SET bank_bin=$2,account_number=$3,account_name=$4,updated_at=clock_timestamp()`,
      [guest, p.bankBin, p.accountNumber, p.accountName],
    )
    const rooms = await this.db.query("SELECT room_id FROM room WHERE host_guest_id=$1 AND state='SETTLING'", [
      guest,
    ])
    for (const r of rooms) this.events.room(r.room_id, 'room.profileChanged')
    return ok
  }
  @Get('rooms/:id/my-payment')
  async myPayment(@Param('id') id: string, @Who() guest: string): Promise<MyPayment> {
    const r = await member(this.db, id, guest)
    requireState(r.state === 'SETTLING', 'Phòng không còn chờ thanh toán.')
    const [payment] = await this.db.query<Payment>(paymentFields + 'WHERE p.room_id=$1 AND p.participant_id=$2', [
      id,
      r.participant_id,
    ])
    if (!payment) return { payment: null, profile: null, qr: null }
    const profile = await profileFor(this.db, r.host_guest_id)
    const qr = profile
      ? await generateVietQR(profile, payment.amountDue, payment.transferRef).catch(() => null)
      : null
    return { payment, profile, qr }
  }
  @Post('payments/:id/report')
  @UseInterceptors(FileInterceptor('receipt', { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } }))
  async report(@Param('id') id: string, @Who() guest: string, @UploadedFile() receipt?: { buffer: Buffer }) {
    const payment = await privatePayment(this.db, id, guest)
    requireState(['UNPAID', 'DISPUTED'].includes(payment.status), 'Khoản này đã được báo chuyển.')
    return this.actions.change(
      id,
      guest,
      'REPORTED_PAID',
      undefined,
      receipt ? await receiptImage(receipt.buffer) : undefined,
    )
  }
}

@Controller()
export class ReconciliationController {
  constructor(
    private db: Database,
    private actions: PaymentActions,
  ) {}
  @Get('rooms/:id/payments')
  async payments(@Param('id') id: string, @Who() guest: string) {
    await host(this.db, id, guest, false)
    return this.db.query(paymentFields + 'WHERE p.room_id=$1 ORDER BY p.participant_id', [id])
  }
  @Get('payments/:id')
  async detail(@Param('id') id: string, @Who() guest: string) {
    const payment = await privatePayment(this.db, id, guest)
    const history = await this.db.query(
      `SELECT h.from_status AS "fromStatus",h.to_status AS "toStatus",
      h.reason,h.changed_at AS "changedAt",a.history_id AS "receiptId"
      FROM payment_history h LEFT JOIN payment_receipt a USING(history_id)
      WHERE h.payment_id=$1 ORDER BY h.changed_at`,
      [id],
    )
    return { ...payment, history }
  }
  @Get('payments/:id/receipts/:receiptId')
  async image(@Param('id') id: string, @Param('receiptId') receiptId: string, @Who() guest: string) {
    await privatePayment(this.db, id, guest)
    const [row] = await this.db.query(
      `SELECT a.image FROM payment_receipt a JOIN payment_history h USING(history_id)
      WHERE h.payment_id=$1 AND h.history_id=$2`,
      [id, uuid.parse(receiptId)],
    )
    return new StreamableFile(Buffer.from(found(row).image), { type: 'image/jpeg', disposition: 'inline' })
  }
  @Post('payments/:id/confirm')
  confirm(@Param('id') id: string, @Who() guest: string) {
    return this.actions.change(id, guest, 'RECONCILED')
  }
  @Post('payments/:id/reject')
  reject(@Param('id') id: string, @Who() guest: string, @Body() body: unknown) {
    return this.actions.change(id, guest, 'DISPUTED', z.object({ reason: text(255) }).parse(body).reason)
  }
}
