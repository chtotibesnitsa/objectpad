-- PeoplePad storage. Only the server (service role) reads or writes these; the browser never talks to the database.
create table if not exists public.pp_docs (
  coll text not null,
  id text not null,
  data jsonb not null,
  u1 text,
  u2 text,
  k1 text,
  k2 text,
  n1 bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (coll, id)
);
create unique index if not exists pp_docs_u1 on public.pp_docs (coll, u1) where u1 is not null;
create unique index if not exists pp_docs_u2 on public.pp_docs (coll, u2) where u2 is not null;
create index if not exists pp_docs_k1 on public.pp_docs (coll, k1, n1 desc);
create index if not exists pp_docs_k2 on public.pp_docs (coll, k2, n1 desc);
create index if not exists pp_docs_n1 on public.pp_docs (coll, n1 desc);

create table if not exists public.pp_hits (
  key text primary key,
  n integer not null,
  until timestamptz not null
);

-- Row level security with no policies: the anon and authenticated roles get nothing.
alter table public.pp_docs enable row level security;
alter table public.pp_hits enable row level security;
revoke all on public.pp_docs from anon, authenticated;
revoke all on public.pp_hits from anon, authenticated;

-- Atomic rate-limit counter in a fixed window.
create or replace function public.pp_hit(p_key text, p_window_ms bigint)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare result integer;
begin
  insert into public.pp_hits as h (key, n, until)
  values (p_key, 1, now() + (p_window_ms || ' milliseconds')::interval)
  on conflict (key) do update
    set n = case when h.until < now() then 1 else h.n + 1 end,
        until = case when h.until < now() then now() + (p_window_ms || ' milliseconds')::interval else h.until end
  returning n into result;
  return result;
end;
$$;
revoke all on function public.pp_hit(text, bigint) from public, anon, authenticated;
grant execute on function public.pp_hit(text, bigint) to service_role;

-- Buckets: source photos stay private; published portraits, cartoons and 3D models are public.
insert into storage.buckets (id, name, public, file_size_limit)
values ('pp-private', 'pp-private', false, 5242880), ('pp-public', 'pp-public', true, 52428800)
on conflict (id) do nothing;
