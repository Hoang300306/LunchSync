import { randomInt } from 'node:crypto'
import type { Queryable } from '../../common/persistence'
import { found, requireState } from '../../common/http'
import { transition } from '../session/state'

// Every caller already holds the parent room lock, including the scheduler.
export async function finishPoll(tx: Queryable, roomId: string, actor: string | null, choice?: string) {
  const [poll] = await tx.query("SELECT poll_id FROM poll WHERE room_id=$1 AND state='OPEN'", [roomId])
  requireState(poll, 'Bình chọn đã kết thúc.')
  const options = await tx.query(
    `SELECT o.option_id,o.restaurant_name,o.deep_link,count(v.vote_id)::int AS votes
    FROM poll_option o LEFT JOIN vote v USING(option_id) WHERE o.poll_id=$1
    GROUP BY o.option_id ORDER BY votes DESC`,
    [poll.poll_id],
  )
  const top = options.filter((o) => o.votes === options[0].votes)
  const winner = choice ? found(top.find((o) => o.option_id === choice)) : top[randomInt(top.length)]
  await tx.query("UPDATE poll SET state='CLOSED',winner_option_id=$1 WHERE poll_id=$2", [
    winner.option_id,
    poll.poll_id,
  ])
  await tx.query('UPDATE room SET restaurant_name=$2,restaurant_link=$3 WHERE room_id=$1', [
    roomId,
    winner.restaurant_name,
    winner.deep_link,
  ])
  await transition(tx, { room_id: roomId, state: 'DECIDING' }, 'ORDERING', actor, 'POLL_CLOSED')
}
