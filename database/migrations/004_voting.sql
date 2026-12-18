CREATE TABLE poll (
  poll_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL UNIQUE REFERENCES room,
  state varchar(8) NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN', 'CLOSED')),
  voting_deadline timestamptz NOT NULL,
  winner_option_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX open_poll_deadlines ON poll (voting_deadline) WHERE state = 'OPEN';

CREATE TABLE poll_option (
  option_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES poll,
  restaurant_name varchar(150) NOT NULL CHECK (btrim(restaurant_name) <> ''),
  deep_link varchar(500),
  UNIQUE (poll_id, option_id)
);

ALTER TABLE poll ADD FOREIGN KEY (poll_id, winner_option_id)
  REFERENCES poll_option (poll_id, option_id);

CREATE TABLE vote (
  vote_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES poll,
  option_id uuid NOT NULL,
  participant_id uuid NOT NULL REFERENCES participant,
  voted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (poll_id, participant_id),
  FOREIGN KEY (poll_id, option_id) REFERENCES poll_option (poll_id, option_id)
);

CREATE FUNCTION validate_vote_room() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM poll JOIN participant USING (room_id)
    WHERE poll_id = NEW.poll_id AND participant_id = NEW.participant_id
  ) THEN
    RAISE EXCEPTION 'Participant cannot vote outside their room' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER vote_validate_room BEFORE INSERT OR UPDATE OF poll_id, participant_id
  ON vote FOR EACH ROW EXECUTE FUNCTION validate_vote_room();
