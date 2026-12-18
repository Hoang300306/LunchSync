import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common'
import { z } from 'zod'
import { Who } from '../../common/auth'
import { deepLink, found, ok, text, uuid } from '../../common/http'
import { Database } from '../../common/persistence'
import { listRooms } from '../session/room-store'

@Controller('me')
export class HistoryController {
  constructor(private db: Database) {}
  @Get('history')
  rooms(@Who() guest: string) {
    return listRooms(this.db, guest, true)
  }

  @Get('favorites')
  favorites(@Who() guest: string) {
    return this.db.query(
      'SELECT favorite_id AS id,name,deep_link AS "deepLink" FROM favorite_restaurant WHERE guest_id=$1 ORDER BY name',
      [guest],
    )
  }
  @Post('favorites')
  async save(@Who() guest: string, @Body() body: unknown) {
    const data = z.object({ name: text(150), deepLink }).parse(body)
    await this.db.query(
      `INSERT INTO favorite_restaurant(guest_id,name,deep_link) VALUES ($1,$2,$3)
      ON CONFLICT(guest_id,name) DO UPDATE SET deep_link=$3`,
      [guest, data.name, data.deepLink],
    )
    return ok
  }
  @Delete('favorites/:id')
  async remove(@Who() guest: string, @Param('id') id: string) {
    found(
      (
        await this.db.query(
          'DELETE FROM favorite_restaurant WHERE guest_id=$1 AND favorite_id=$2 RETURNING favorite_id',
          [guest, uuid.parse(id)],
        )
      )[0],
    )
    return ok
  }
}
