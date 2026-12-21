-- A roll stays hidden from the room until the roller finishes or skips the reel.
ALTER TABLE roll_history ADD COLUMN revealed_at timestamptz;
ALTER TABLE roll_history ADD COLUMN roll_number integer;

WITH ordered AS (
  SELECT roll_id, row_number() OVER (PARTITION BY room_id ORDER BY created_at, roll_id) AS number
  FROM roll_history
)
UPDATE roll_history h
SET revealed_at = h.created_at, roll_number = o.number
FROM ordered o
WHERE o.roll_id = h.roll_id;

CREATE UNIQUE INDEX roll_history_room_number ON roll_history (room_id, roll_number);
CREATE INDEX roll_history_pending ON roll_history (room_id) WHERE revealed_at IS NULL;
