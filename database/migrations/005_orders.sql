CREATE TABLE order_item (
  item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES room,
  participant_id uuid NOT NULL,
  name varchar(150) NOT NULL CHECK (btrim(name) <> ''),
  quantity integer NOT NULL CHECK (quantity >= 1),
  unit_price bigint NOT NULL CHECK (unit_price >= 0),
  note varchar(255),
  is_shared boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  FOREIGN KEY (room_id, participant_id) REFERENCES participant (room_id, participant_id)
);
CREATE INDEX order_item_room ON order_item (room_id, created_at);

CREATE TABLE item_share (
  share_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES order_item ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES participant,
  UNIQUE (item_id, participant_id)
);

CREATE FUNCTION validate_share_room() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM order_item i JOIN participant p USING (room_id)
    WHERE i.item_id = NEW.item_id AND p.participant_id = NEW.participant_id
  ) THEN
    RAISE EXCEPTION 'Shared participant does not belong to item room' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER share_validate_room BEFORE INSERT OR UPDATE OF item_id, participant_id
  ON item_share FOR EACH ROW EXECUTE FUNCTION validate_share_room();
