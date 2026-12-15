-- STO-235: allow 4 picks per game instead of 3 (Michael, Dec 15 2026). Room for about 2 per team, and small slates
-- (1-3 games) lose fewer good stories to the cap. The cap stays to keep big nights spread across games.
update app_config set value = '4' where key = 'curation_max_per_game';
