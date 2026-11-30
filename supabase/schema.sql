-- KampusKirim order storage and audit history.
-- Safe to run on a fresh Supabase project or over the original orders table.

begin;

create table if not exists public.orders (
  id text primary key,
  service text not null,
  status text not null default 'opened',
  created_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb
);

alter table public.orders
  add column if not exists updated_at timestamptz,
  add column if not exists submitted_at timestamptz,
  add column if not exists client_created_at timestamptz,
  add column if not exists whatsapp_opened_at timestamptz,
  add column if not exists sent_at timestamptz,
  add column if not exists accepted_at timestamptz,
  add column if not exists in_progress_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists cancelled_at timestamptz,
  add column if not exists source text,
  add column if not exists customer_name text,
  add column if not exists customer_phone text,
  add column if not exists pickup_address text,
  add column if not exists destination_address text,
  add column if not exists origin_lat double precision,
  add column if not exists origin_lng double precision,
  add column if not exists destination_lat double precision,
  add column if not exists destination_lng double precision,
  add column if not exists distance_meters integer,
  add column if not exists delivery_fee integer,
  add column if not exists admin_phone text;

-- Backfill the original table and expose frequently queried values as columns.
update public.orders
set updated_at = coalesce(updated_at, created_at, now()),
    submitted_at = coalesce(submitted_at, created_at, now()),
    whatsapp_opened_at = coalesce(whatsapp_opened_at, created_at, now()),
    source = coalesce(source, 'web'),
    client_created_at = coalesce(
      client_created_at,
      case
        when payload ->> 'createdAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
          then (payload ->> 'createdAt')::timestamptz
      end
    ),
    customer_name = coalesce(customer_name, payload #>> '{values,customer}'),
    customer_phone = coalesce(customer_phone, payload #>> '{values,phone}'),
    pickup_address = coalesce(pickup_address, payload #>> '{values,pickup}'),
    destination_address = coalesce(destination_address, payload #>> '{values,destination}'),
    origin_lat = coalesce(origin_lat, case
      when payload #>> '{delivery,origin,lat}' ~ '^-?[0-9]+([.][0-9]+)?$'
        then (payload #>> '{delivery,origin,lat}')::double precision
    end),
    origin_lng = coalesce(origin_lng, case
      when payload #>> '{delivery,origin,lng}' ~ '^-?[0-9]+([.][0-9]+)?$'
        then (payload #>> '{delivery,origin,lng}')::double precision
    end),
    destination_lat = coalesce(destination_lat, case
      when payload #>> '{delivery,point,lat}' ~ '^-?[0-9]+([.][0-9]+)?$'
        then (payload #>> '{delivery,point,lat}')::double precision
    end),
    destination_lng = coalesce(destination_lng, case
      when payload #>> '{delivery,point,lng}' ~ '^-?[0-9]+([.][0-9]+)?$'
        then (payload #>> '{delivery,point,lng}')::double precision
    end),
    distance_meters = coalesce(distance_meters, case
      when payload #>> '{delivery,distanceMeters}' ~ '^[0-9]+$'
        then (payload #>> '{delivery,distanceMeters}')::integer
    end),
    delivery_fee = coalesce(delivery_fee, case
      when payload #>> '{delivery,fee}' ~ '^[0-9]+$'
        then (payload #>> '{delivery,fee}')::integer
    end),
    admin_phone = coalesce(admin_phone, payload ->> 'admin');

alter table public.orders
  alter column updated_at set default now(),
  alter column updated_at set not null,
  alter column submitted_at set default now(),
  alter column submitted_at set not null,
  alter column whatsapp_opened_at set default now(),
  alter column whatsapp_opened_at set not null,
  alter column source set default 'web',
  alter column source set not null;

alter table public.orders
  drop constraint if exists orders_id_check,
  drop constraint if exists orders_service_check,
  drop constraint if exists orders_status_check,
  drop constraint if exists orders_payload_check,
  drop constraint if exists orders_origin_coordinate_pair,
  drop constraint if exists orders_destination_coordinate_pair,
  drop constraint if exists orders_coordinates_range,
  drop constraint if exists orders_distance_nonnegative,
  drop constraint if exists orders_fee_nonnegative;

alter table public.orders
  add constraint orders_id_check check (id ~ '^([a-f0-9]{16}|[a-f0-9]{32})$'),
  add constraint orders_service_check check (service in ('makanan', 'jastip', 'barang')),
  add constraint orders_status_check check (status in (
    'opened', 'sent', 'accepted', 'in_progress', 'completed', 'cancelled'
  )),
  add constraint orders_payload_check check (
    jsonb_typeof(payload) = 'object'
    and payload ->> 'id' = id
    and payload ->> 'service' = service
    and payload ->> 'status' = status
  ),
  add constraint orders_origin_coordinate_pair check ((origin_lat is null) = (origin_lng is null)),
  add constraint orders_destination_coordinate_pair check ((destination_lat is null) = (destination_lng is null)),
  add constraint orders_coordinates_range check (
    (origin_lat is null or origin_lat between -90 and 90)
    and (origin_lng is null or origin_lng between -180 and 180)
    and (destination_lat is null or destination_lat between -90 and 90)
    and (destination_lng is null or destination_lng between -180 and 180)
  ),
  add constraint orders_distance_nonnegative check (distance_meters is null or distance_meters >= 0),
  add constraint orders_fee_nonnegative check (delivery_fee is null or delivery_fee >= 0);

create table if not exists public.order_events (
  id bigint generated always as identity primary key,
  order_id text not null references public.orders(id) on delete cascade,
  event_type text not null check (event_type in ('order_submitted', 'status_changed', 'order_updated')),
  actor text not null check (actor in ('customer', 'system', 'admin')),
  source text not null,
  created_at timestamptz not null default now(),
  old_status text,
  new_status text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object')
);

-- Existing orders get one migration event so the history starts with a baseline.
insert into public.order_events (order_id, event_type, actor, source, created_at, new_status, metadata)
select orders.id, 'order_submitted', 'customer', 'migration', orders.submitted_at,
       orders.status, jsonb_build_object('backfilled', true)
from public.orders as orders
where not exists (
  select 1 from public.order_events as events
  where events.order_id = orders.id and events.event_type = 'order_submitted'
);

create or replace function public.set_order_timestamps()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at := now();

  if tg_op = 'INSERT' then
    case new.status
      when 'sent' then new.sent_at := coalesce(new.sent_at, now());
      when 'accepted' then new.accepted_at := coalesce(new.accepted_at, now());
      when 'in_progress' then new.in_progress_at := coalesce(new.in_progress_at, now());
      when 'completed' then new.completed_at := coalesce(new.completed_at, now());
      when 'cancelled' then new.cancelled_at := coalesce(new.cancelled_at, now());
      else null;
    end case;
  elsif new.status is distinct from old.status then
    new.payload := jsonb_set(new.payload, '{status}', to_jsonb(new.status), true);
    case new.status
      when 'sent' then new.sent_at := coalesce(new.sent_at, now());
      when 'accepted' then new.accepted_at := coalesce(new.accepted_at, now());
      when 'in_progress' then new.in_progress_at := coalesce(new.in_progress_at, now());
      when 'completed' then new.completed_at := coalesce(new.completed_at, now());
      when 'cancelled' then new.cancelled_at := coalesce(new.cancelled_at, now());
      else null;
    end case;
  end if;

  return new;
end;
$$;

create or replace function public.log_order_history()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  changed_fields text[];
  event_actor text;
  event_source text;
begin
  if tg_op = 'INSERT' then
    insert into public.order_events (
      order_id, event_type, actor, source, new_status, metadata
    ) values (
      new.id, 'order_submitted', 'customer', new.source, new.status,
      jsonb_build_object('service', new.service)
    );
    return new;
  end if;

  select coalesce(array_agg(changes.key order by changes.key), array[]::text[])
    into changed_fields
  from (
    select coalesce(new_row.key, old_row.key) as key
    from jsonb_each(to_jsonb(new)) as new_row(key, value)
    full join jsonb_each(to_jsonb(old)) as old_row(key, value) using (key)
    where new_row.value is distinct from old_row.value
      and coalesce(new_row.key, old_row.key) <> 'updated_at'
  ) as changes;

  if cardinality(changed_fields) = 0 then
    return new;
  end if;

  event_actor := coalesce(nullif(current_setting('kampuskirim.audit_actor', true), ''), 'system');
  event_source := coalesce(nullif(current_setting('kampuskirim.audit_source', true), ''), 'database');

  insert into public.order_events (
    order_id, event_type, actor, source, old_status, new_status, metadata
  ) values (
    new.id,
    case when old.status is distinct from new.status then 'status_changed' else 'order_updated' end,
    event_actor, event_source, old.status, new.status,
    jsonb_build_object('changed_fields', to_jsonb(changed_fields))
  );
  return new;
end;
$$;

-- The 128-bit order id acts as an unguessable capability for this one transition.
-- Legacy 64-bit ids remain readable but cannot be used by this public RPC.
create or replace function public.mark_order_sent(p_order_id text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_order_id !~ '^[a-f0-9]{32}$' then
    return false;
  end if;

  perform set_config('kampuskirim.audit_actor', 'customer', true);
  perform set_config('kampuskirim.audit_source', 'web', true);

  update public.orders
  set status = 'sent'
  where id = p_order_id and status = 'opened';

  return found;
end;
$$;

drop trigger if exists orders_set_timestamps on public.orders;
create trigger orders_set_timestamps
  before insert or update on public.orders
  for each row execute function public.set_order_timestamps();

drop trigger if exists orders_log_history on public.orders;
create trigger orders_log_history
  after insert or update on public.orders
  for each row execute function public.log_order_history();

create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_created_at_idx on public.orders (status, created_at desc);
create index if not exists orders_service_created_at_idx on public.orders (service, created_at desc);
create index if not exists orders_customer_phone_idx on public.orders (customer_phone) where customer_phone is not null;
create index if not exists order_events_order_created_at_idx on public.order_events (order_id, created_at desc);
create index if not exists order_events_type_created_at_idx on public.order_events (event_type, created_at desc);

comment on table public.orders is 'Current order state, queryable fields, server timestamps, and the complete original web payload.';
comment on column public.orders.created_at is 'Server time when the order row was first persisted.';
comment on column public.orders.client_created_at is 'Browser draft creation time; informational and supplied by the client.';
comment on column public.orders.submitted_at is 'Server time when the order was submitted from the website.';
comment on column public.orders.updated_at is 'Server time of the most recent row change.';
comment on table public.order_events is 'Append-only order timeline written by database triggers.';
comment on column public.order_events.created_at is 'Server time when this history event was recorded.';
comment on column public.order_events.metadata is 'Changed column names and non-sensitive event context; avoids copying personal data into the audit log.';

alter table public.orders enable row level security;
alter table public.order_events enable row level security;

grant usage on schema public to anon;
revoke all on table public.orders from public, anon, authenticated;
revoke all on table public.order_events from public, anon, authenticated;
revoke all on function public.set_order_timestamps() from public, anon, authenticated;
revoke all on function public.log_order_history() from public, anon, authenticated;
revoke all on function public.mark_order_sent(text) from public, anon, authenticated;
grant insert (
  id, service, status, client_created_at, customer_name, customer_phone,
  pickup_address, destination_address, origin_lat, origin_lng,
  destination_lat, destination_lng, distance_meters, delivery_fee,
  admin_phone, payload
) on public.orders to anon;
grant execute on function public.mark_order_sent(text) to anon;

drop policy if exists "allow order submissions" on public.orders;
drop policy if exists "allow_order_submissions" on public.orders;
create policy "allow_order_submissions"
  on public.orders
  for insert
  to anon
  with check (
    status in ('opened', 'sent')
    and service in ('makanan', 'jastip', 'barang')
    and jsonb_typeof(payload) = 'object'
    and payload ->> 'id' = id
    and payload ->> 'service' = service
    and payload ->> 'status' = status
  );

commit;
