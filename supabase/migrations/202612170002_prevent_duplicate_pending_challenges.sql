create unique index if not exists challenges_one_pending_per_pair
on public.challenges (
  least(challenger_id, challenged_id),
  greatest(challenger_id, challenged_id)
)
where status = 'pending';
