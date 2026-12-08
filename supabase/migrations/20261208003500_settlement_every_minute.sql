-- STO-19: settle every minute instead of every five, so a finalized win reaches My Picks about a minute after Kalshi
-- finalizes it. The job already writes the result and pays in one transaction, and a run with nothing to settle is one
-- cheap query plus a Kalshi call only for markets with open picks whose game has started.
update app_config set value = '"* * * * *"' where key = 'settlement_schedule_et';
