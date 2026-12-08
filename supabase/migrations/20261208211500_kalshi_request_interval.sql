-- STO-212: Kalshi's spacing between requests was hard-coded at 700 ms in the worker (ADR-018 says tunables live here).
-- Read by ingest, the poller and settlement through their own loader, not the startup config (STO-106).
-- Integration tests set it to 0, so mocked Kalshi calls don't wait.
insert into app_config (key, value, value_type, min_value, max_value, is_public, description) values
  ('kalshi_request_interval_ms', '700', 'int', 0, 10000, false,
   'Minimum gap between two Kalshi API requests, shared by every worker job. 700 (about 1.4 requests a second) stays under the rate that has triggered 429s; raise it during a 429 storm');
