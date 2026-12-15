-- Derra POS — Complete Supabase PostgreSQL Schema & Seed Data
-- Run this inside your Supabase SQL Editor

create extension if not exists "uuid-ossp";

-- 1. Products & Inventory
create table if not exists products (
  id uuid primary key default uuid_generate_v4(),
  sku text unique not null,
  name text not null,
  category text not null check (category in ('Coffee', 'Pastry', 'Cold Drinks', 'Merch')),
  price numeric(10, 2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  low_stock_threshold integer not null default 15,
  icon text default '☕',
  created_at timestamptz default now()
);

-- 2. Customers & Loyalty
create table if not exists customers (
  id uuid primary key default uuid_generate_v4(),
  full_name text not null,
  phone text unique,
  email text,
  tier text not null default 'Member' check (tier in ('Member', 'Silver', 'VIP Gold')),
  points integer not null default 0,
  stamps integer not null default 0,
  created_at timestamptz default now()
);

-- 3. Orders / Transactions
create table if not exists orders (
  id uuid primary key default uuid_generate_v4(),
  receipt_number text unique not null,
  customer_id uuid references customers(id) on delete set null,
  subtotal numeric(10, 2) not null,
  discount numeric(10, 2) not null default 0,
  tax numeric(10, 2) not null default 0,
  total numeric(10, 2) not null,
  payment_method text not null check (payment_method in ('Card', 'Cash', 'QR')),
  points_earned integer not null default 0,
  status text not null default 'Completed',
  created_at timestamptz default now()
);

-- 4. Order Line Items
create table if not exists order_items (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name text not null,
  unit_price numeric(10, 2) not null,
  quantity integer not null check (quantity > 0),
  line_total numeric(10, 2) not null
);

-- Atomic Checkout RPC (Creates order, inserts items, deducts stock, awards loyalty points)
create or replace function process_pos_checkout(
  p_receipt_number text,
  p_customer_id uuid,
  p_subtotal numeric,
  p_discount numeric,
  p_tax numeric,
  p_total numeric,
  p_payment_method text,
  p_points_earned integer,
  p_items jsonb
) returns uuid
language plpgsql
security definer
as $$
declare
  v_order_id uuid;
  v_item jsonb;
begin
  insert into orders (
    receipt_number, customer_id, subtotal, discount, tax, total, payment_method, points_earned
  ) values (
    p_receipt_number, p_customer_id, p_subtotal, p_discount, p_tax, p_total, p_payment_method, p_points_earned
  ) returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into order_items (order_id, product_id, product_name, unit_price, quantity, line_total)
    values (
      v_order_id,
      (v_item->>'product_id')::uuid,
      v_item->>'product_name',
      (v_item->>'unit_price')::numeric,
      (v_item->>'quantity')::integer,
      (v_item->>'line_total')::numeric
    );

    update products
    set stock = greatest(0, stock - (v_item->>'quantity')::integer)
    where id = (v_item->>'product_id')::uuid;
  end loop;

  if p_customer_id is not null then
    update customers
    set points = points + p_points_earned,
        stamps = least(10, stamps + 1),
        tier = case
          when points + p_points_earned >= 5000 then 'VIP Gold'
          when points + p_points_earned >= 1500 then 'Silver'
          else 'Member'
        end
    where id = p_customer_id;
  end if;

  return v_order_id;
end;
$$;

-- Enable Row Level Security (Open policies for quick start; restrict with auth.uid() in production)
alter table products enable row level security;
alter table customers enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;

create policy "Public read/write products" on products for all using (true) with check (true);
create policy "Public read/write customers" on customers for all using (true) with check (true);
create policy "Public read/write orders" on orders for all using (true) with check (true);
create policy "Public read/write order_items" on order_items for all using (true) with check (true);

-- Seed Initial Products
insert into products (sku, name, category, price, stock, low_stock_threshold, icon) values
  ('SKU0001', 'Artisan Espresso', 'Coffee', 3.50, 120, 20, '☕'),
  ('SKU0002', 'Velvet Cappuccino', 'Coffee', 4.50, 85, 20, '🥛'),
  ('SKU0003', 'Caramel Macchiato', 'Coffee', 5.00, 64, 15, '🍮'),
  ('SKU0004', 'Iced Vanilla Latte', 'Cold Drinks', 4.75, 11, 15, '🧊'),
  ('SKU0005', 'Cold Brew Tonic', 'Cold Drinks', 5.25, 42, 15, '🥤'),
  ('SKU0006', 'Matcha Oat Freeze', 'Cold Drinks', 5.50, 0, 15, '🍵'),
  ('SKU0007', 'Butter Croissant', 'Pastry', 3.25, 38, 12, '🥐'),
  ('SKU0008', 'Almond Tart Slice', 'Pastry', 4.25, 9, 12, '🍰'),
  ('SKU0009', 'Cinnamon Brioche', 'Pastry', 3.75, 29, 10, '🥯'),
  ('SKU0010', 'Derra Ceramic Mug', 'Merch', 16.00, 24, 8, '🏺'),
  ('SKU0011', 'House Roast Beans 250g', 'Merch', 14.50, 50, 10, '🫘'),
  ('SKU0012', 'Insulated Tumbler', 'Merch', 22.00, 18, 8, '🧉')
on conflict (sku) do nothing;

-- Seed Initial Customers
insert into customers (full_name, phone, email, tier, points, stamps) values
  ('Kwame Mensah', '+233 55 505 7204', 'kwame.mensah@example.com', 'VIP Gold', 10000, 8),
  ('Amina Yussif', '+233 24 412 8890', 'amina.yussif@example.com', 'Silver', 2450, 5),
  ('Daniel Osei', '+233 20 881 3341', 'daniel.osei@example.com', 'Member', 620, 2)
on conflict (phone) do nothing;
