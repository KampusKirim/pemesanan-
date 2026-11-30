begin;

-- Keep role assignments outside the API-exposed public schema. Admins are
-- promoted manually by a trusted project owner; public sign-up never grants it.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin')),
  created_at timestamptz not null default now()
);
alter table private.user_roles enable row level security;
revoke all on table private.user_roles from public, anon, authenticated;

create or replace function public.is_kampuskirim_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, private
as $$
  select exists (
    select 1 from private.user_roles
    where user_id = auth.uid() and role = 'admin'
  );
$$;
revoke all on function public.is_kampuskirim_admin() from public, anon;
grant execute on function public.is_kampuskirim_admin() to authenticated;

alter table public.orders
  add column if not exists customer_id uuid references auth.users(id) on delete set null,
  add column if not exists delivery_proof_path text,
  add column if not exists delivery_proof_uploaded_at timestamptz,
  add column if not exists completed_by uuid references auth.users(id) on delete set null;

create index if not exists orders_customer_created_at_idx
  on public.orders (customer_id, created_at desc) where customer_id is not null;

-- A customer may only mark their own order as sent. The opaque order id remains
-- an additional guard, not a replacement for authentication.
create or replace function public.mark_order_sent(p_order_id text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or p_order_id !~ '^[a-f0-9]{32}$' then
    return false;
  end if;

  perform set_config('kampuskirim.audit_actor', 'customer', true);
  perform set_config('kampuskirim.audit_source', 'web', true);

  update public.orders
  set status = 'sent'
  where id = p_order_id
    and customer_id = auth.uid()
    and status = 'opened';

  return found;
end;
$$;
revoke all on function public.mark_order_sent(text) from public, anon, authenticated;
grant execute on function public.mark_order_sent(text) to authenticated;

create or replace function public.guard_kampuskirim_order_update()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if new.delivery_proof_path is distinct from old.delivery_proof_path then
    if not public.is_kampuskirim_admin()
      or old.status <> 'in_progress'
      or new.status <> 'completed'
      or new.delivery_proof_path !~ ('^' || old.id || '/[a-f0-9-]+[.]jpg$') then
      raise exception 'A delivery proof can only be attached by an admin while completing an in-progress order.';
    end if;
    new.delivery_proof_uploaded_at := now();
    new.completed_by := auth.uid();
  end if;

  if new.status is distinct from old.status then
    if old.status = 'opened' and new.status = 'sent'
      and old.customer_id = auth.uid() then
      perform set_config('kampuskirim.audit_actor', 'customer', true);
      perform set_config('kampuskirim.audit_source', 'web', true);
    elsif public.is_kampuskirim_admin() then
      if not (
        (old.status in ('opened', 'sent') and new.status in ('accepted', 'cancelled'))
        or (old.status = 'accepted' and new.status in ('in_progress', 'cancelled'))
        or (old.status = 'in_progress' and new.status in ('completed', 'cancelled'))
      ) then
        raise exception 'Invalid order status transition.';
      end if;
      if new.status = 'completed' and new.delivery_proof_path is null then
        raise exception 'A delivery photo is required to complete an order.';
      end if;
      if new.status = 'completed' and new.delivery_proof_path is not distinct from old.delivery_proof_path then
        new.delivery_proof_uploaded_at := coalesce(old.delivery_proof_uploaded_at, now());
        new.completed_by := auth.uid();
      end if;
      perform set_config('kampuskirim.audit_actor', 'admin', true);
      perform set_config('kampuskirim.audit_source', 'admin_dashboard', true);
    else
      raise exception 'Only the order owner may mark an order as sent, and only admins may change its processing status.';
    end if;
  end if;

  return new;
end;
$$;
revoke all on function public.guard_kampuskirim_order_update() from public, anon, authenticated;

drop trigger if exists orders_guard_kampuskirim_update on public.orders;
create trigger orders_guard_kampuskirim_update
  before update on public.orders
  for each row execute function public.guard_kampuskirim_order_update();

alter table public.orders enable row level security;
alter table public.order_events enable row level security;

grant usage on schema public to authenticated;
revoke all on table public.orders from public, anon, authenticated;
revoke all on table public.order_events from public, anon, authenticated;
grant select on public.orders to authenticated;
grant insert (
  id, customer_id, service, status, client_created_at, customer_name, customer_phone,
  pickup_address, destination_address, origin_lat, origin_lng,
  destination_lat, destination_lng, distance_meters, delivery_fee,
  admin_phone, payload
) on public.orders to authenticated;
grant update (status, delivery_proof_path) on public.orders to authenticated;
grant select on public.order_events to authenticated;

drop policy if exists "allow_order_submissions" on public.orders;
drop policy if exists "kampuskirim_customers_and_admins_read_orders" on public.orders;
drop policy if exists "kampuskirim_customers_create_own_orders" on public.orders;
drop policy if exists "kampuskirim_admins_update_orders" on public.orders;
create policy "kampuskirim_customers_and_admins_read_orders"
  on public.orders for select to authenticated
  using (customer_id = auth.uid() or public.is_kampuskirim_admin());
create policy "kampuskirim_customers_create_own_orders"
  on public.orders for insert to authenticated
  with check (
    customer_id = auth.uid()
    and status = 'opened'
    and service in ('makanan', 'jastip', 'barang')
    and jsonb_typeof(payload) = 'object'
    and payload ->> 'id' = id
    and payload ->> 'service' = service
    and payload ->> 'status' = 'opened'
  );
create policy "kampuskirim_admins_update_orders"
  on public.orders for update to authenticated
  using (public.is_kampuskirim_admin())
  with check (public.is_kampuskirim_admin());

drop policy if exists "kampuskirim_customers_and_admins_read_order_events" on public.order_events;
create policy "kampuskirim_customers_and_admins_read_order_events"
  on public.order_events for select to authenticated
  using (
    public.is_kampuskirim_admin()
    or exists (
      select 1 from public.orders
      where orders.id = order_events.order_id
        and orders.customer_id = auth.uid()
    )
  );

-- Delivery images are private objects; only admins upload, and the order owner
-- can read the proof after the order is completed.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('delivery-proofs', 'delivery-proofs', false, 8388608, array['image/jpeg']::text[])
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "kampuskirim_admins_upload_delivery_proofs" on storage.objects;
drop policy if exists "kampuskirim_admins_delete_delivery_proofs" on storage.objects;
drop policy if exists "kampuskirim_read_own_completed_delivery_proof" on storage.objects;
create policy "kampuskirim_admins_upload_delivery_proofs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'delivery-proofs'
    and public.is_kampuskirim_admin()
    and name ~ '^[a-f0-9]{32}/[a-f0-9-]+[.]jpg$'
    and exists (
      select 1 from public.orders
      where orders.id = split_part(name, '/', 1)
        and orders.status = 'in_progress'
    )
  );
create policy "kampuskirim_admins_delete_delivery_proofs"
  on storage.objects for delete to authenticated
  using (bucket_id = 'delivery-proofs' and public.is_kampuskirim_admin());
create policy "kampuskirim_read_own_completed_delivery_proof"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'delivery-proofs'
    and (
      public.is_kampuskirim_admin()
      or exists (
        select 1 from public.orders
        where orders.id = split_part(name, '/', 1)
          and orders.customer_id = auth.uid()
          and orders.status = 'completed'
          and orders.delivery_proof_path = storage.objects.name
      )
    )
  );

commit;
