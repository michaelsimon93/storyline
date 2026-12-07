-- STO-177: a card keeps showing its last price and stays pickable until the price is 15 minutes old.
-- place_pick and the app both read this one setting, so the server and the card agree on when a price is too old.
update app_config set value = '900' where key = 'max_price_age_seconds';
