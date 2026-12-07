-- STO-41: a new card state for "ESPN says the game is final, Kalshi has no result yet".
-- Its own migration: a new enum value can't be used in the transaction that adds it. The view
-- that uses it is in the next migration.
alter type card_state add value if not exists 'final_pending' after 'settled';
