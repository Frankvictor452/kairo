-- Dedicated Supabase project. Run once as postgres. Never reset a live ledger.
begin;
create schema kairo;
revoke all on schema kairo from public, anon, authenticated, service_role;

-- One permanent binding for this pilot. No rolling budget or nonce reset.
create table kairo.pilot (
  singleton boolean primary key default true check(singleton),
  binding text unique check(binding ~ '^[0-9a-f]{64}$'),
  base_nonce bigint check(base_nonce >= 0),
  window_start timestamptz not null default now(),
  hits smallint not null default 0 check(hits between 0 and 20)
);
insert into kairo.pilot default values;

create table kairo.actions (
  slot smallint primary key check(slot between 1 and 5),
  sponsor_nonce bigint not null unique check(sponsor_nonce >= 0),
  intent text not null unique check(intent ~ '^0x[0-9a-f]{64}$'),
  hash text not null unique check(hash ~ '^0x[0-9a-f]{64}$'),
  envelope text not null check(length(envelope) between 80 and 32000),
  reserved bigint not null check(reserved = 190000000000000),
  state text not null default 'prepared' check(state in ('prepared','sending','confirmed','reverted')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  settled_at timestamptz,
  block_number bigint,
  block_hash text check(block_hash ~ '^0x[0-9a-f]{64}$'),
  gas bigint check(gas between 21000 and 1900000),
  price bigint check(price between 0 and 100000000),
  fee bigint generated always as (gas * price) stored,
  check ((state in ('confirmed','reverted')) = (settled_at is not null))
);
alter table kairo.actions enable row level security;
alter table kairo.pilot enable row level security;
revoke all on all tables in schema kairo from public, anon, authenticated, service_role;

-- Only this RPC is exposed. The row lock spans a single short DB transaction.
create function public.kairo_ledger(op text, identity_key text, initial_nonce bigint, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p kairo.pilot;
  a kairo.actions;
  count_used int;
  cost bigint;
begin
  select * into strict p from kairo.pilot where singleton for update;
  if identity_key is null or initial_nonce is null then raise exception 'invalid identity'; end if;
  if op='bind' and p.binding is null and not exists(select from kairo.actions) then
    update kairo.pilot set binding=identity_key,base_nonce=initial_nonce where singleton;
    return 'true';
  end if;
  if p.binding is distinct from identity_key or p.base_nonce is distinct from initial_nonce then
    raise exception 'pilot mismatch';
  end if;
  case op
  when 'bind' then return 'true';
  when 'rate' then
    if clock_timestamp() >= p.window_start + interval '60 seconds' then
      update kairo.pilot set window_start=clock_timestamp(),hits=1 where singleton;
    elsif p.hits>=20 then return 'false';
    else update kairo.pilot set hits=hits+1 where singleton; end if;
    return 'true';
  when 'read' then
    return (select coalesce(jsonb_agg(to_jsonb(t) order by t.slot),'[]'::jsonb) from kairo.actions t);
  when 'reserve' then
    select count(*),coalesce(sum(reserved),0) into count_used,cost from kairo.actions;
    if (payload->>'slot')::int is distinct from count_used+1 or
       (payload->>'nonce')::bigint is distinct from p.base_nonce+count_used or
       exists(select from kairo.actions where state <> 'confirmed') or
       cost+190000000000000>950000000000000 then raise exception 'slot unavailable'; end if;
    insert into kairo.actions(slot,sponsor_nonce,intent,hash,envelope,reserved)
      values(count_used+1,p.base_nonce+count_used,payload->>'intent',payload->>'hash',
             payload->>'envelope',(payload->>'reserved')::bigint);
    return 'true';
  when 'claim' then
    update kairo.actions set state='sending',claimed_at=clock_timestamp()
      where hash=payload->>'hash' and state='prepared' returning * into a;
    if not found then return 'false'; end if;
    return 'true';
  when 'settle' then
    if (payload->>'block')::bigint is null or (payload->>'block')::bigint<=0
      or payload->>'blockHash' is null or payload->>'gas' is null or payload->>'price' is null
      or (payload->>'state' is null or payload->>'state' not in ('confirmed','reverted'))
      then raise exception 'invalid receipt'; end if;
    update kairo.actions set state=payload->>'state',settled_at=clock_timestamp(),
      block_number=(payload->>'block')::bigint,block_hash=payload->>'blockHash',
      gas=(payload->>'gas')::bigint,price=(payload->>'price')::bigint
      where hash=payload->>'hash' and state='sending';
    return to_jsonb(found);
  else raise exception 'unsupported operation';
  end case;
end;
$$;
revoke all on function public.kairo_ledger(text,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.kairo_ledger(text,text,bigint,jsonb) to service_role;
commit;
