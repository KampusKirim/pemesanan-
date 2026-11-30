# KampusKirim database

Run [`schema.sql`](./schema.sql) in the Supabase SQL Editor. It can be run on a fresh project or over the earlier `orders` table; existing rows are backfilled into queryable columns and get a baseline history event.

For customer accounts, the admin dashboard, status updates, and delivery-proof photos, run [`migrations/20261130_customer_admin_delivery_proof.sql`](./migrations/20261130_customer_admin_delivery_proof.sql) after `schema.sql`. The migration preserves existing orders, creates a private `delivery-proofs` Storage bucket, and leaves orders without an account visible to admins only.

Set the Supabase Project URL and public publishable key in [`../database-config.js`](../database-config.js). Never put a `secret` or `service_role` key in browser code.

## Accounts and admin access

Customers and admins create an account with the same email/password form in the website. Public sign-up never grants admin access. To promote an account, first register it, then run this in the SQL Editor, replacing the email:

```sql
insert into private.user_roles (user_id, role)
select id, 'admin'
from auth.users
where lower(email) = lower('admin@example.com')
on conflict (user_id) do update set role = excluded.role;
```

Configure the Supabase Auth Site URL and allowed redirect URLs to the deployed website URL (or the local HTTPS/localhost URL used for development). If email confirmation is enabled, users must confirm their address before signing in.

The website only lets authenticated customers create orders and read their own orders. Admin access is enforced by database RLS policies; hiding the admin menu is not the security boundary. Delivery photos are compressed in the browser and uploaded to the private Storage bucket. Customers can read their own proof only after the order is completed.

## Tables and storage

- `orders` stores the current order state, customer owner, searchable fields, coordinates, delivery quote, and the original JSON payload. Delivery proof path and completion metadata are stored here; image bytes are not.
- `order_events` stores the append-only timeline. Database triggers record submissions and row changes, including old and new status and changed column names.
- `private.user_roles` stores admin role assignments and is not exposed through the public Data API.
- The private `delivery-proofs` Storage bucket stores compressed proof images.

## Timestamps

- `created_at`: server time the order row was created.
- `client_created_at`: browser draft creation time; informational and supplied by the client.
- `submitted_at` and `whatsapp_opened_at`: server time the order was handed off to WhatsApp.
- `updated_at`: server time of the latest row change.
- `sent_at`, `accepted_at`, `in_progress_at`, `completed_at`, `cancelled_at`: first server time the order entered each matching status.
- `order_events.created_at`: server time each history event was recorded.

Current statuses are `opened`, `sent`, `accepted`, `in_progress`, `completed`, and `cancelled`. The customer-facing page records `opened` when the WhatsApp handoff starts and calls the `mark_order_sent` RPC when the customer marks the message as sent. The admin dashboard moves orders through `accepted`, `in_progress`, and `completed`; completing an order requires an uploaded delivery photo. Status changes are recorded by the database trigger.

## Useful queries

Recent orders:

```sql
select id, customer_id, service, status, customer_name, created_at, updated_at,
       submitted_at, sent_at, accepted_at, in_progress_at, completed_at, cancelled_at,
       delivery_proof_path
from public.orders
order by created_at desc
limit 50;
```

Timeline for one order:

```sql
select created_at, event_type, actor, source, old_status, new_status, metadata
from public.order_events
where order_id = 'ORDER_ID'
order by created_at;
```
