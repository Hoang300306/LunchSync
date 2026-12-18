CREATE TABLE payment_profile (
  profile_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id uuid NOT NULL UNIQUE REFERENCES guest,
  bank_bin varchar(6) NOT NULL CHECK (bank_bin ~ '^[0-9]{6}$'),
  account_number varchar(20) NOT NULL CHECK (account_number ~ '^[0-9]+$'),
  account_name varchar(100) NOT NULL CHECK (btrim(account_name) <> ''),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE settlement (
  settlement_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL UNIQUE REFERENCES room,
  t_food bigint NOT NULL CHECK (t_food >= 0),
  f_ship bigint NOT NULL CHECK (f_ship >= 0),
  v_app bigint NOT NULL CHECK (v_app >= 0 AND v_app <= t_food + f_ship),
  receipt_total bigint NOT NULL CHECK (receipt_total = t_food + f_ship - v_app),
  r_host bigint NOT NULL,
  policy_snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
