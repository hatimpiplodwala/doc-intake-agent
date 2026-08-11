-- Run once against the Neon database, e.g. in the Neon SQL Editor.

create table if not exists intake_records (
  id                bigint generated always as identity primary key,
  created_at        timestamptz not null default now(),
  file_name         text        not null,

  -- The eight extracted fields. All nullable: a field the document does not
  -- show is stored as null, never as a guess or an empty string.
  carrier_name      text,
  vehicle_plate     text,
  waste_stream_code text,
  gross_weight_kg   numeric,
  tare_weight_kg    numeric,
  net_weight_kg     numeric,
  -- Text, not date. An unreadable or impossible date is an exception we still
  -- want on record; a date column would reject the row and lose it.
  document_date     text,
  site_name         text,

  status            text  not null check (status in ('clean', 'exception')),
  issues            jsonb not null default '[]'::jsonb
);

-- The exception queue is the query this table exists to answer.
create index if not exists intake_records_status_created_at_idx
  on intake_records (status, created_at desc);
