CREATE TABLE payment (
  payment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES room,
  participant_id uuid NOT NULL,
  amount_due bigint NOT NULL CHECK (amount_due >= 0),
  status varchar(14) NOT NULL DEFAULT 'UNPAID'
    CHECK (status IN ('UNPAID', 'REPORTED_PAID', 'RECONCILED', 'DISPUTED')),
  transfer_ref varchar(40) NOT NULL UNIQUE CHECK (btrim(transfer_ref) <> ''),
  reported_at timestamptz,
  confirmed_at timestamptz,
  reject_reason varchar(255),
  is_waived boolean NOT NULL DEFAULT false,
  last_reminded_at timestamptz,
  UNIQUE (room_id, participant_id),
  FOREIGN KEY (room_id, participant_id) REFERENCES participant (room_id, participant_id)
);
CREATE INDEX payment_status ON payment (room_id, status);

CREATE TABLE payment_history (
  history_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payment,
  from_status varchar(14) NOT NULL CHECK (from_status IN ('UNPAID', 'REPORTED_PAID', 'RECONCILED', 'DISPUTED')),
  to_status varchar(14) NOT NULL CHECK (to_status IN ('UNPAID', 'REPORTED_PAID', 'RECONCILED', 'DISPUTED')),
  reason varchar(255),
  changed_by uuid NOT NULL REFERENCES participant,
  changed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_status <> 'DISPUTED' OR NULLIF(btrim(reason), '') IS NOT NULL)
);
CREATE INDEX payment_history_entries ON payment_history (payment_id, changed_at);

CREATE FUNCTION validate_history_room() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM payment p JOIN participant a USING (room_id)
    WHERE p.payment_id = NEW.payment_id AND a.participant_id = NEW.changed_by
  ) THEN
    RAISE EXCEPTION 'Payment actor does not belong to room' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER history_validate_room BEFORE INSERT OR UPDATE OF payment_id, changed_by
  ON payment_history FOR EACH ROW EXECUTE FUNCTION validate_history_room();
