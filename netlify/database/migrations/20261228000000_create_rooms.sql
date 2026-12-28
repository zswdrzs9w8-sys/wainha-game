CREATE TABLE wainha_rooms (
  code text PRIMARY KEY,
  state jsonb NOT NULL,
  version uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
