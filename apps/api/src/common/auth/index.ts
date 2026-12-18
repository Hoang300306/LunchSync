import { createHash, randomBytes } from 'node:crypto'
import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { parse, serialize } from 'cookie'
import type { Request, Response } from 'express'
import type { IncomingHttpHeaders } from 'node:http'
import type { Guest } from '@lunchsync/contracts'
import { Database, type Queryable } from '../persistence'
import { requireAccess, text } from '../http'

const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const key = 'ls_guest'
export function checkOrigin(headers: IncomingHttpHeaders) {
  if (headers['sec-fetch-site'] === 'cross-site') return false
  if (!headers.origin) return true
  if (process.env.PUBLIC_ORIGIN) return headers.origin === process.env.PUBLIC_ORIGIN
  return headers.origin === 'http://' + headers.host || headers.origin === 'https://' + headers.host
}

export async function identify(db: Queryable, headers: IncomingHttpHeaders): Promise<Guest | null> {
  const token = parse(headers.cookie ?? '')[key]
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
  const [guest] = await db.query<Guest>(
    'SELECT guest_id AS id, display_name AS "displayName" FROM guest WHERE token_hash=$1',
    [digest(token)],
  )
  return guest ?? null
}
export type GuestRequest = Request & { guest?: Guest | null }

@Injectable()
export class GuestGuard implements CanActivate {
  constructor(private readonly db: Database) {}
  async canActivate(ctx: ExecutionContext) {
    if (ctx.getType() !== 'http') return true
    const req = ctx.switchToHttp().getRequest<GuestRequest>()
    if (!['GET', 'HEAD'].includes(req.method)) requireAccess(checkOrigin(req.headers))
    req.guest = await identify(this.db, req.headers)
    return true
  }
}
export const Who = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const guest = ctx.switchToHttp().getRequest<GuestRequest>().guest
  if (!guest) throw new UnauthorizedException('Hãy tạo hoặc tham gia phòng trước.')
  return guest.id
})

export async function useGuest(tx: Queryable, existing: Guest | null | undefined, name?: string) {
  if (existing) return { guest: existing, token: undefined }
  const token = randomBytes(32).toString('hex')
  const [guest] = await tx.query<Guest>(
    `INSERT INTO guest(display_name,token_hash) VALUES ($1,$2)
    RETURNING guest_id AS id, display_name AS "displayName"`,
    [text(50).parse(name), digest(token)],
  )
  return { guest, token }
}
export function setCookie(res: Response, token?: string) {
  if (token)
    res.setHeader(
      'Set-Cookie',
      serialize(key, token, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 90,
        secure: process.env.PUBLIC_ORIGIN?.startsWith('https://') || process.env.NODE_ENV === 'production',
      }),
    )
}
