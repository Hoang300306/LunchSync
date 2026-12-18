CREATE TABLE guest (
  guest_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name varchar(50) NOT NULL CHECK (btrim(display_name) <> ''),
  token_hash varchar(64) NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);

CREATE TABLE room (
  room_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
  pin varchar(12) NOT NULL CHECK (length(pin) >= 6),
  url varchar(255) NOT NULL,
  state varchar(12) NOT NULL DEFAULT 'DRAFT' CHECK (
    state IN ('DRAFT', 'DECIDING', 'ORDERING', 'LOCKED', 'SETTLING', 'CLOSED', 'CANCELLED')
  ),
  cut_off_time timestamptz NOT NULL,
  host_guest_id uuid NOT NULL REFERENCES guest,
  restaurant_name varchar(150),
  restaurant_link varchar(500),
  chosen_dish varchar(100),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

CREATE UNIQUE INDEX room_active_pin ON room (pin) WHERE state NOT IN ('CLOSED', 'CANCELLED');
CREATE INDEX room_deadlines ON room (state, cut_off_time);
