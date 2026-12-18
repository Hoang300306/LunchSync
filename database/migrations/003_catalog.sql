CREATE TABLE dish_catalog (
  dish_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
  category varchar(50) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (category, name)
);

ALTER TABLE room ADD COLUMN rolled_dish_id uuid REFERENCES dish_catalog;

CREATE TABLE favorite_restaurant (
  favorite_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id uuid NOT NULL REFERENCES guest,
  name varchar(150) NOT NULL CHECK (btrim(name) <> ''),
  deep_link varchar(500),
  last_used_at timestamptz,
  UNIQUE (guest_id, name)
);
