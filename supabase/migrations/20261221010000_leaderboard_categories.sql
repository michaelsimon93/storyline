-- STO-267: the Leaders tab's Wins and Volume boards, beside Return (STO-236).
-- Rules (Michael, Dec 20):
--   * Wins = how many settled picks won.
--   * Volume = play money staked on settled picks (won, lost, void), free credits included. Open picks don't count
--     until they settle, so the board moves when results land, like Return and Wins.
--   * Everything else is Return's rule: all-time, ties share a rank (A-Z within), you're listed once you have a won or
--     lost pick, and only rank, name, the number and the caller's own gap leave the function.
--
-- Why one function with a category and not two siblings: the listing rule, ranking, cutoff and "behind" gap are the
-- tricky part, and they now live once. Only the per-user number differs by category. leaderboard_return() becomes a
-- thin wrapper over it, so the app that's live during the deploy keeps working and Return has one definition.

create function leaderboard(p_category text)
returns table (rank integer, display_name text, value integer, is_me boolean,
               behind_rank integer, behind_value integer)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if p_category is null or p_category not in ('return', 'wins', 'volume') then
    raise exception 'unknown leaderboard category: %', p_category using errcode = '22023';
  end if;

  return query
  with totals as (
    select p.user_id,
           (case p_category
              -- Return: cash back minus cash staked (netOf() in web/lib/my-picks.ts). A free credit staked no cash.
              when 'return' then sum(coalesce(p.payout_cents, 0) - case when p.credit_id is null then p.stake_cents else 0 end)
              when 'wins'   then count(*) filter (where p.status = 'won')
              when 'volume' then sum(p.stake_cents)
            end)::integer as value
    from picks p
    where p.status <> 'open'
    group by p.user_id
    having count(*) filter (where p.status in ('won', 'lost')) > 0
  ),
  ranked as (
    select t.user_id, pr.display_name, t.value,
           rank() over (order by t.value desc)::integer as rank
    from totals t
    join profiles pr on pr.user_id = t.user_id
  ),
  me as (select r.rank, r.value from ranked r where r.user_id = auth.uid()),
  ahead as (
    -- The lowest number still above mine is the rank right ahead of me.
    select r.rank, r.value from ranked r, me
    where r.value > me.value
    order by r.value asc limit 1
  )
  select r.rank, r.display_name, r.value, coalesce(r.user_id = auth.uid(), false),
         case when r.user_id = auth.uid() then (select a.rank from ahead a) end,
         case when r.user_id = auth.uid() then (select a.value - r.value from ahead a) end
  from ranked r
  where r.rank <= config_int('leaderboard_size') or r.user_id = auth.uid()
  order by r.rank, lower(r.display_name);
end $$;

revoke all on function leaderboard(text) from public, anon, authenticated;
grant execute on function leaderboard(text) to authenticated;

-- Same columns as before, so callers don't change. Grants on a replaced function are kept.
create or replace function leaderboard_return()
returns table (rank integer, display_name text, return_cents integer, is_me boolean,
               behind_rank integer, behind_cents integer)
language sql stable security definer set search_path = public as $$
  select l.rank, l.display_name, l.value, l.is_me, l.behind_rank, l.behind_value from leaderboard('return') l
$$;
