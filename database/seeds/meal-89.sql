-- Optional database-only fixture for the worked example on p. 89. Run on a test database.
DO $$
DECLARE
  sample_guest uuid;
  sample_participant uuid;
  sample_room uuid;
  names text[] := ARRAY['Host', 'An', 'Bình', 'Chi'];
  dishes text[] := ARRAY['Cơm gà', 'Phở gà', 'Cơm tấm', 'Bún chả'];
  prices integer[] := ARRAY[58000, 45000, 72000, 35000];
BEGIN
  FOR i IN 1..4 LOOP
    INSERT INTO guest(display_name, token_hash)
    VALUES (names[i], encode(sha256(gen_random_uuid()::text::bytea), 'hex'))
    RETURNING guest_id INTO sample_guest;

    IF i = 1 THEN
      INSERT INTO room(name, pin, url, state, cut_off_time, host_guest_id)
      VALUES ('Ví dụ trang 89', 'DEMO89', '/join/DEMO89', 'LOCKED', now(), sample_guest)
      RETURNING room_id INTO sample_room;
      INSERT INTO split_policy(room_id) VALUES (sample_room);
      INSERT INTO favorite_restaurant(guest_id, name)
      VALUES (sample_guest, 'Quán thử A'), (sample_guest, 'Quán thử B');
    END IF;

    INSERT INTO participant(room_id, guest_id, display_name, is_host, joined_at)
    VALUES (sample_room, sample_guest, names[i], i = 1, now() - (5-i) * interval '1 minute')
    RETURNING participant_id INTO sample_participant;
    INSERT INTO order_item(room_id, participant_id, name, quantity, unit_price)
    VALUES (sample_room, sample_participant, dishes[i], 1, prices[i]);
  END LOOP;
END;
$$;
