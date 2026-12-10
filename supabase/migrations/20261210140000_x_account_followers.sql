-- STO-222: a follower line for X accounts. Reverses Michael's Nov 25 "no follower threshold" call (he asked for one on Dec 10,
-- after rejecting five low-quality accounts). The count is Grok's word, not verified, so it ships shown-only: the flag below
-- turns on the filter once Michael has checked a few counts against X. Approved accounts are exempt; rejected stay rejected.

alter table x_accounts
  add column followers         integer check (followers >= 0),   -- the last count Grok gave; null = never given
  add column followers_seen_at timestamptz,                      -- when that count was given
  add constraint x_accounts_followers_dated check ((followers is null) = (followers_seen_at is null));

insert into app_config (key, value, value_type, min_value, max_value, is_public, description) values
  ('x_min_followers', '5000', 'int', 0, 10000000, false,
   'With x_follower_filter on: posts from unapproved X accounts under this many followers (or with no known count) store no signals');

insert into feature_flags (key, description, enabled, is_public) values
  ('x_follower_filter', 'Apply x_min_followers to unapproved X accounts. Off: follower counts are only shown in the #testing report (STO-222)', false, false);
