-- STO-203: Michael's review of the accounts the Dec 8 X report-only run pulled from (#testing, slate 2026-12-08).
--
-- Approving or rejecting is a hand-run update until the admin dashboard; it ships as a migration, like the STO-144 seed, so
-- the decision is reviewed, lands in production on merge, and stays on record. Handles are stored lower case, without the @.
-- Each insert is an upsert, so it works whether or not the worker has recorded the handle yet. The trigger stamps reviewed_at.

-- Approved. An approval never overrides an earlier rejection (same rule as STO-144). joedellera was already approved.
insert into x_accounts (handle, status) values
  ('sportsanalystss', 'approved'), ('sportsandra', 'approved'), ('joedellera', 'approved')
on conflict (handle) do update set status = 'approved' where x_accounts.status = 'unreviewed';

-- Rejected. A rejection always wins: it is the latest call on these handles. The worker's next X run withdraws any of their
-- posts already stored as attributed (withdrawUnapproved), so nothing they said can reach a blurb.
insert into x_accounts (handle, status) values
  ('tohasin_mmvi_', 'rejected'), ('ghostxwriterx', 'rejected'), ('only1shacra', 'rejected'), ('reekopicks', 'rejected'),
  ('yennysports', 'rejected')
on conflict (handle) do update set status = 'rejected' where x_accounts.status <> 'rejected';
