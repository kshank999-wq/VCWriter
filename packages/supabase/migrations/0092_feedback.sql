-- Comments and suggestions from inside the program (addendum 50).
--
-- One row per message. Written only by the server (service role) from
-- /api/feedback, which accepts a message signed in or not; read and triaged
-- only by administrators through the admin console, which also uses the
-- service role. So the table has row level security on and no policy: no
-- writer, signed in or not, can read anybody's feedback, their own included,
-- through the API.
--
-- Nothing of the writer's work is stored: the kind, the message they typed,
-- whether they would like an answer and where, and the program's own facts
-- about where it was sent from.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('feature', 'workflow', 'comment', 'problem')),
  message text not null check (char_length(message) between 1 and 5000),
  may_contact boolean not null default false,
  contact_email text not null default '',
  app_version text not null default '',
  platform text not null default '',
  os_version text not null default '',
  language text not null default '',
  screen text not null default '',
  format text not null default '',
  status text not null default 'new' check (status in ('new', 'read', 'planned', 'done', 'declined')),
  admin_note text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists feedback_created_idx on public.feedback (created_at desc);
create index if not exists feedback_user_idx on public.feedback (user_id);
create index if not exists feedback_status_idx on public.feedback (status, created_at desc);

alter table public.feedback enable row level security;

comment on table public.feedback is
  'Comments and suggestions sent from VC Writer (addendum 50). Service role only: written by /api/feedback, read in the admin console.';
