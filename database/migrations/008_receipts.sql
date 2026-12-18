-- Reports can be disputed and resubmitted. Keep each receipt with its own status change.
CREATE TABLE payment_receipt (
  history_id uuid PRIMARY KEY REFERENCES payment_history ON DELETE CASCADE,
  image bytea NOT NULL CHECK (octet_length(image) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
