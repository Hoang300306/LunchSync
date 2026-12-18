import { PGlite, types } from '@electric-sql/pglite'
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { Pool } from 'pg'

// Both src/common/persistence and dist/common/persistence sit at the same depth.
const root = resolve(__dirname, '../../../../..')

export interface Queryable {
  query<T = any>(sql: string, params?: unknown[]): Promise<T[]>
}

interface Connection extends Queryable {
  execScript(sql: string): Promise<void>
}

async function migrate(tx: Connection) {
  const directory = join(root, 'database', 'migrations')
  const files = (await readdir(directory)).filter((name) => /^\d{3}_.*\.sql$/.test(name)).sort()
  if (!files.length) throw new Error('No LunchSync migrations found')

  // The lock covers first startup too, when multiple API instances may see an empty DB.
  await tx.query('SELECT pg_advisory_xact_lock(549121)')
  await tx.query(`CREATE TABLE IF NOT EXISTS lunchsync_migration (
    filename text PRIMARY KEY,
    checksum text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`)
  const applied = await tx.query<{ filename: string; checksum: string }>(
    'SELECT filename, checksum FROM lunchsync_migration',
  )
  const known = new Map(applied.map((row) => [row.filename, row.checksum]))
  for (const name of files) {
    const sql = (await readFile(join(directory, name), 'utf8')).replace(/\r\n/g, '\n')
    const checksum = createHash('sha256').update(sql).digest('hex')
    if (known.has(name)) {
      if (known.get(name) !== checksum) throw new Error('Previously applied migration has changed: ' + name)
      continue
    }
    await tx.execScript(sql)
    await tx.query('INSERT INTO lunchsync_migration(filename, checksum) VALUES ($1, $2)', [name, checksum])
  }
  // Idempotent reference data only. Demo rooms are never created at startup.
  await tx.execScript(await readFile(join(root, 'database/seeds/catalog.sql'), 'utf8'))
}

@Injectable()
export class Database implements Queryable, OnModuleInit, OnModuleDestroy {
  private pool?: Pool
  private lite?: PGlite

  async onModuleInit() {
    const connectionString = process.env.DATABASE_URL
    if (connectionString) {
      this.pool = new Pool({ connectionString })
    } else {
      const location = process.env.PGLITE_DIR || '.data/lunchsync'
      const dataDir = location === 'memory://' ? location : resolve(root, location)
      if (dataDir !== 'memory://') await mkdir(dirname(dataDir), { recursive: true })
      this.lite = new PGlite(dataDir, {
        // Match pg. Monetary values must never pass through floating-point numbers.
        parsers: {
          [types.INT8]: (value) => value,
          [types.NUMERIC]: (value) => value,
          [types.BYTEA]: (value) => Buffer.from(value.slice(2), 'hex'),
        },
      })
    }
    try {
      await this.withTransaction(migrate)
    } catch (error) {
      await this.onModuleDestroy()
      throw error
    }
  }

  async query<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
    if (this.pool) return (await this.pool.query(sql, params)).rows as T[]
    if (this.lite) return (await this.lite.query<T>(sql, params)).rows
    throw new Error('Database is not connected')
  }

  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    return this.withTransaction(work)
  }

  private async withTransaction<T>(work: (tx: Connection) => Promise<T>): Promise<T> {
    if (this.lite) {
      return this.lite.transaction((tx) =>
        work({
          query: async <R>(sql: string, params: unknown[] = []) => (await tx.query<R>(sql, params)).rows,
          execScript: async (sql) => {
            await tx.exec(sql)
          },
        }),
      )
    }
    if (!this.pool) throw new Error('Database is not connected')
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await work({
        query: async <R>(sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows as R[],
        execScript: async (sql) => {
          await client.query(sql)
        },
      })
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async onModuleDestroy() {
    await this.pool?.end()
    await this.lite?.close()
    this.pool = undefined
    this.lite = undefined
  }
}
