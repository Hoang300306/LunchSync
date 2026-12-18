CREATE TABLE participant (
  participant_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES room,
  guest_id uuid NOT NULL REFERENCES guest,
  display_name varchar(50) NOT NULL CHECK (btrim(display_name) <> ''),
  is_host boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, guest_id),
  UNIQUE (room_id, participant_id)
);

CREATE UNIQUE INDEX participant_host ON participant (room_id) WHERE is_host;
CREATE INDEX participant_rooms ON participant (guest_id, joined_at DESC);

-- A guest's role is local to a single room.
CREATE FUNCTION validate_host_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_host <> (SELECT host_guest_id = NEW.guest_id FROM room WHERE room_id = NEW.room_id) THEN
    RAISE EXCEPTION 'Host role does not match room owner' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER participant_validate_host AFTER INSERT OR UPDATE OF room_id, guest_id, is_host
  ON participant FOR EACH ROW EXECUTE FUNCTION validate_host_role();

CREATE TABLE split_policy (
  policy_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL UNIQUE REFERENCES room,
  shipping_mode varchar(12) NOT NULL DEFAULT 'EQUAL' CHECK (shipping_mode IN ('EQUAL', 'PROPORTIONAL')),
  voucher_mode varchar(12) NOT NULL DEFAULT 'PROPORTIONAL' CHECK (voucher_mode IN ('EQUAL', 'PROPORTIONAL')),
  rounding_enabled boolean NOT NULL DEFAULT true,
  rounding_unit integer NOT NULL DEFAULT 1000 CHECK (rounding_unit > 0),
  shared_items_equal boolean NOT NULL DEFAULT true
);

CREATE TABLE room_log (
  log_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES room,
  actor_participant_id uuid,
  action varchar(20) NOT NULL,
  old_state varchar(12),
  new_state varchar(12),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (room_id, actor_participant_id) REFERENCES participant (room_id, participant_id)
);
CREATE INDEX room_log_entries ON room_log (room_id, created_at);
