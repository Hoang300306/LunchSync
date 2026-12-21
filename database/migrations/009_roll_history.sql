CREATE TABLE roll_history (
  roll_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES room,
  participant_id uuid NOT NULL,
  dish_id uuid NOT NULL REFERENCES dish_catalog,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (room_id, participant_id) REFERENCES participant (room_id, participant_id)
);

CREATE INDEX roll_history_room ON roll_history (room_id, created_at);
