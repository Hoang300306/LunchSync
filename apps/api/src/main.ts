import { createApp } from './app'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import type { NextFunction, Request, Response } from 'express'

async function start() {
  const app = await createApp()
  const web = resolve(__dirname, '../../web/dist')
  const index = resolve(web, 'index.html')
  if (existsSync(index)) {
    app.useStaticAssets(web)
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === 'GET' && /^\/(rooms|join|history)(\/|$)/.test(req.path)) return res.sendFile(index)
      next()
    })
  }
  app.enableShutdownHooks()
  try {
    await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1')
    console.log('LunchSync · ' + (await app.getUrl()) + (existsSync(index) ? '/' : '/api/health'))
  } catch (error) {
    await app.close()
    throw error
  }
}
start().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
