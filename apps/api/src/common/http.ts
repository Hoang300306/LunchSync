import {
  ArgumentsHost,
  Catch,
  ConflictException,
  ExceptionFilter,
  ForbiddenException,
  HttpException,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import type { Response } from 'express'
import { z } from 'zod'

export const uuid = z.uuid()
export const money = z
  .string()
  .refine((v) => /^(0|[1-9][0-9]{0,18})$/.test(v) && BigInt(v) <= 9223372036854775807n)
export const text = (length: number) => z.string().trim().min(1).max(length)
export const dateTime = z.iso.datetime({ offset: true }).transform((value) => new Date(value))
export const deepLink = z
  .union([z.url({ protocol: /^https$/ }).max(500), z.literal('')])
  .nullish()
  .transform((value) => value || null)
export const policySchema = z.object({
  shippingMode: z.enum(['EQUAL', 'PROPORTIONAL']),
  voucherMode: z.enum(['EQUAL', 'PROPORTIONAL']),
  roundingEnabled: z.boolean(),
  roundingUnit: z.number().int().positive().max(1000000).default(1000),
})
export function requireState(
  allowed: unknown,
  message = 'Trạng thái đã thay đổi. Vui lòng tải lại phòng.',
): asserts allowed {
  if (!allowed) throw new ConflictException(message)
}
export function requireAccess(allowed: unknown): asserts allowed {
  if (!allowed) throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này.')
}
export function found<T>(row: T | undefined): T {
  if (!row) throw new NotFoundException('Không tìm thấy dữ liệu.')
  return row
}
export const ok = { ok: true } as const

@Catch()
export class ApiFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>()
    if (error instanceof z.ZodError) {
      const field = error.issues[0]?.path.join('.') ?? ''
      return res
        .status(422)
        .json({
          code: 'INVALID_INPUT',
          field,
          message: 'Dữ liệu chưa hợp lệ' + (field ? ' (' + field + ').' : '.'),
        })
    }
    if (error instanceof HttpException) {
      const status = error.getStatus()
      const codes: Record<number, string> = {
        400: 'BAD_REQUEST',
        401: 'LOGIN_REQUIRED',
        403: 'FORBIDDEN',
        404: 'NOT_FOUND',
        409: 'CONFLICT',
        413: 'TOO_LARGE',
        422: 'INVALID_INPUT',
      }
      return res
        .status(status)
        .json({
          code: codes[status] ?? 'REQUEST_ERROR',
          message: status === 413 ? 'Ảnh tối đa 5 MB.' : error.message,
        })
    }
    const code = (error as { code?: string })?.code
    if (code && ['23505', '23503', '23514', '22003', '22P02'].includes(code)) {
      return res.status(409).json({ code: 'CONFLICT', message: 'Dữ liệu trùng, không hợp lệ hoặc đã thay đổi.' })
    }
    Logger.error(error instanceof Error ? error.stack : 'Unknown error', 'API')
    return res.status(500).json({ code: 'SERVER_ERROR', message: 'Máy chủ gặp lỗi. Vui lòng thử lại.' })
  }
}
