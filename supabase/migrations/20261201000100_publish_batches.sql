-- Publish batches (automation step 2): after each model run the site puts
-- the new match cards and their captions in a batch, and asks the owner to
-- approve it by email (and Telegram when set up). Nothing is ever posted
-- without approval; posting itself is step 3.

create table public.publish_batches (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('preview', 'results', 'summary')),
  matchday_id uuid references public.matchdays (id) on delete cascade,
  model_run_id uuid references public.model_runs (id) on delete set null,
  -- The cards, in order: [{"type": "preview" | "result" | "matchday-summary", "id": uuid}].
  -- Their images are /api/cards/<type>/<id>?format=x|ig.
  cards jsonb not null check (jsonb_typeof(cards) = 'array'),
  caption_x text not null check (length(caption_x) <= 2000),
  caption_ig text not null check (length(caption_ig) <= 2200),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'posted', 'failed', 'expired')),
  -- Why the batch failed (a banned word, a caption too long, ...).
  failure text,
  -- Which channel decided first: the other channel's buttons then say "Already handled".
  decided_via text check (decided_via in ('email', 'telegram', 'admin')),
  decided_at timestamptz,
  -- Problems sending the approval email or Telegram message (the batch still waits in admin).
  notify_errors text,
  -- Telegram messages that belong to this batch, so replies and buttons find it.
  telegram_message_ids bigint[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Unapproved batches expire after a day: nothing is posted from an old batch.
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index publish_batches_created_idx on public.publish_batches (created_at desc);

-- Admins read and edit in /admin/batches; the server creates and decides with the service role.
alter table public.publish_batches enable row level security;
revoke all on public.publish_batches from anon, authenticated;
grant all on public.publish_batches to service_role;
grant select, update on public.publish_batches to authenticated;
create policy "publish_batches: admins read" on public.publish_batches
  for select to authenticated using ((select public.is_admin()));
create policy "publish_batches: admins edit" on public.publish_batches
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
