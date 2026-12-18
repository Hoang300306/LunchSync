import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets'
import type { Server, Socket } from 'socket.io'
import type { PrivateEvent, RoomEvent } from '@lunchsync/contracts'
import { Database } from '../../common/persistence'
import { checkOrigin, identify } from '../../common/auth'
import { uuid } from '../../common/http'

@WebSocketGateway({ transports: ['polling', 'websocket'] })
export class Realtime {
  @WebSocketServer() private server!: Server
  constructor(private readonly db: Database) {}

  @SubscribeMessage('joinRoom')
  async join(@ConnectedSocket() socket: Socket, @MessageBody() roomId: string) {
    const headers = socket.handshake.headers
    if (!checkOrigin(headers) || !uuid.safeParse(roomId).success) return { ok: false }
    const guest = await identify(this.db, headers)
    if (!guest) return { ok: false }
    const [member] = await this.db.query(
      'SELECT participant_id FROM participant WHERE guest_id=$1 AND room_id=$2',
      [guest.id, roomId],
    )
    if (!member) return { ok: false }
    for (const channel of socket.rooms) if (channel !== socket.id) await socket.leave(channel)
    await socket.join(['room:' + roomId, 'member:' + member.participant_id])
    return { ok: true }
  }
  room(roomId: string, event: RoomEvent) {
    this.server.to('room:' + roomId).emit(event, { roomId })
  }
  privateEvent(participantId: string, event: PrivateEvent, payload: Record<string, string>) {
    this.server.to('member:' + participantId).emit(event, payload)
  }
}
