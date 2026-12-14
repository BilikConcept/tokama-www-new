create table public.tokama_subscriptions (
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  purpose text not null check (purpose in ('newsletter', 'christmas_launch')),
  locale text not null check (locale in ('pl', 'en')),
  consent_version text not null,
  subscribed_at timestamptz not null default now(),
  primary key (email, purpose)
);

alter table public.tokama_subscriptions enable row level security;
revoke all on table public.tokama_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.tokama_subscriptions to service_role;
