import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { NextFunction, Request, Response } from 'express'
import { GuestGuard } from './common/auth'
import { ApiFilter } from './common/http'
import { Database } from './common/persistence'
import { Realtime } from './subsystems/realtime'
import { SessionScheduler } from './subsystems/scheduler'
import { RoomController } from './modules/session/room.controller'
import { SessionController } from './modules/session/session.controller'
import { DecisionController, PollController } from './modules/decision/decision.controller'
import { OrderController } from './modules/order/order.controller'
import { SettlementController } from './modules/billing/settlement.controller'
import { PaymentActions, PaymentController, ReconciliationController } from './modules/billing/payment.controller'
import { HistoryController } from './modules/support/history.controller'

@Module({
  controllers: [
    RoomController,
    SessionController,
    DecisionController,
    PollController,
    OrderController,
    SettlementController,
    PaymentController,
    ReconciliationController,
    HistoryController,
  ],
  providers: [Database, Realtime, SessionScheduler, PaymentActions, { provide: APP_GUARD, useClass: GuestGuard }],
})
class AppModule {}

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'],
    abortOnError: false,
  })
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    next()
  })
  app.setGlobalPrefix('api')
  app.useGlobalFilters(new ApiFilter())
  return app
}
