-- STO-148: team colors and jersey numbers for card art (design.md §2, §3).
-- Both are filled by the worker's ingest (only the worker calls ESPN, ADR-003). Nullable: a team or
-- player without them still renders (the card falls back). `players.headshot_url` already exists.

alter table teams
  add column primary_color   text check (primary_color   ~ '^#[0-9A-Fa-f]{6}$'),
  add column secondary_color text check (secondary_color ~ '^#[0-9A-Fa-f]{6}$');

-- Text, not int: "0" and "00" are different numbers. Null when ESPN lists none.
alter table players
  add column jersey_number text check (jersey_number ~ '^[0-9]{1,2}$');
