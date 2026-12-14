-- RotaFood — Schema PostgreSQL para Supabase (inclui Auth, RLS e Índices)
-- Execute no SQL Editor do Supabase em ordem.

create extension if not exists "pgcrypto";

-- 1. Perfis de Usuários (vinculados ao auth.users)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null unique,
  role text not null default 'cliente' check (role in ('admin', 'lojista', 'cliente')),
  telefone text,
  avatar text,
  bloqueado boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Endereços de Entrega
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  apelido text default 'Casa',
  rua text not null,
  numero text not null,
  bairro text not null,
  cidade text not null,
  uf text not null default 'SP',
  cep text not null,
  complemento text,
  padrao boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Categorias Globais do Marketplace
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  slug text not null unique,
  icone text not null default 'utensils',
  imagem_url text,
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. Lojas / Estabelecimentos
create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.users(id) on delete set null,
  nome text not null,
  slug text not null unique,
  logo_url text,
  banner_url text,
  descricao text not null default '',
  endereco text not null default '',
  categoria_id uuid references public.categories(id) on delete set null,
  categorias_ids uuid[] not null default '{}',
  taxa_entrega numeric(10, 2) not null default 0,
  taxas_bairro_json jsonb not null default '[]'::jsonb,
  tempo_medio integer not null default 35,
  avaliacao numeric(3, 2) not null default 4.8,
  total_avaliacoes integer not null default 0,
  aberto boolean not null default true,
  status text not null default 'aberta' check (status in ('aberta', 'fechada', 'pausada')),
  pagamentos_aceitos text[] not null default array['pix', 'cartao', 'dinheiro'],
  horario_json jsonb not null default '{"abertura":"10:00","fechamento":"23:00"}'::jsonb,
  created_at timestamptz not null default now()
);

-- 5. Categorias do Cardápio de Cada Loja
create table if not exists public.store_categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  nome text not null,
  ordem integer not null default 0,
  ativo boolean not null default true
);

-- 6. Produtos do Cardápio
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  category_id uuid references public.store_categories(id) on delete set null,
  nome text not null,
  descricao text not null default '',
  foto_url text,
  preco numeric(10, 2) not null check (preco >= 0),
  preco_promo numeric(10, 2) check (preco_promo is null or preco_promo >= 0),
  disponivel boolean not null default true,
  tempo_preparo integer not null default 20,
  tags text[] not null default '{}',
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);

-- 7. Adicionais / Opcionais de Produtos
create table if not exists public.product_options (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  grupo text not null default 'Adicionais',
  nome text not null,
  preco numeric(10, 2) not null default 0 check (preco >= 0),
  obrigatorio boolean not null default false,
  max_escolhas integer not null default 1 check (max_escolhas >= 1),
  ordem integer not null default 0
);

-- 8. Pedidos
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  user_id uuid references public.users(id) on delete set null,
  store_id uuid not null references public.stores(id) on delete restrict,
  cliente_nome text not null,
  cliente_telefone text not null,
  endereco_json jsonb not null,
  status text not null default 'recebido' check (status in ('recebido', 'preparando', 'saiu_entrega', 'entregue', 'cancelado')),
  subtotal numeric(10, 2) not null,
  taxa_entrega numeric(10, 2) not null default 0,
  total numeric(10, 2) not null,
  forma_pagamento text not null check (forma_pagamento in ('pix', 'cartao', 'dinheiro')),
  troco numeric(10, 2),
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. Itens do Pedido
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  nome_snapshot text not null,
  quantidade integer not null check (quantidade > 0),
  preco_unitario numeric(10, 2) not null,
  opcionais_json jsonb not null default '[]'::jsonb,
  observacao text
);

-- 10. Avaliações pós-entrega
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  store_id uuid not null references public.stores(id) on delete cascade,
  nota integer not null check (nota between 1 and 5),
  comentario text,
  created_at timestamptz not null default now()
);

-- Índices para performance
create index if not exists idx_stores_categoria on public.stores(categoria_id);
create index if not exists idx_products_store on public.products(store_id, ordem);
create index if not exists idx_orders_user on public.orders(user_id, created_at desc);
create index if not exists idx_orders_store on public.orders(store_id, created_at desc);

-- =====================================================================
-- Row Level Security (RLS)
-- =====================================================================

alter table public.users enable row level security;
alter table public.addresses enable row level security;
alter table public.categories enable row level security;
alter table public.stores enable row level security;
alter table public.store_categories enable row level security;
alter table public.products enable row level security;
alter table public.product_options enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reviews enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role = 'admin' and bloqueado = false
  );
$$;

-- Users
create policy "Users: próprio perfil ou admin" on public.users
  for select using (id = auth.uid() or public.is_admin());
create policy "Users: editar próprio perfil" on public.users
  for update using (id = auth.uid() or public.is_admin());

-- Addresses
create policy "Addresses: dono ou admin" on public.addresses
  for all using (user_id = auth.uid() or public.is_admin());

-- Catálogo público de leitura
create policy "Categories: leitura pública" on public.categories
  for select using (true);
create policy "Categories: escrita admin" on public.categories
  for all using (public.is_admin());

create policy "Stores: leitura pública" on public.stores
  for select using (true);
create policy "Stores: dono ou admin" on public.stores
  for all using (owner_id = auth.uid() or public.is_admin());

create policy "StoreCategories: leitura pública" on public.store_categories
  for select using (true);
create policy "StoreCategories: dono da loja ou admin" on public.store_categories
  for all using (
    public.is_admin() or exists (
      select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid()
    )
  );

create policy "Products: leitura pública" on public.products
  for select using (true);
create policy "Products: dono da loja ou admin" on public.products
  for all using (
    public.is_admin() or exists (
      select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid()
    )
  );

create policy "ProductOptions: leitura pública" on public.product_options
  for select using (true);
create policy "ProductOptions: dono da loja ou admin" on public.product_options
  for all using (
    public.is_admin() or exists (
      select 1 from public.products p
      join public.stores s on s.id = p.store_id
      where p.id = product_id and s.owner_id = auth.uid()
    )
  );

-- Pedidos
create policy "Orders: cliente, lojista da loja ou admin" on public.orders
  for select using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid())
  );
create policy "Orders: criação autenticada" on public.orders
  for insert with check (user_id = auth.uid() or public.is_admin());
create policy "Orders: atualização lojista ou admin" on public.orders
  for update using (
    public.is_admin()
    or exists (select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid())
  );

create policy "OrderItems: acompanha acesso ao pedido" on public.order_items
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and (
        o.user_id = auth.uid()
        or public.is_admin()
        or exists (select 1 from public.stores s where s.id = o.store_id and s.owner_id = auth.uid())
      )
    )
  );

-- Reviews
create policy "Reviews: leitura pública" on public.reviews
  for select using (true);
create policy "Reviews: cliente avalia próprio pedido" on public.reviews
  for insert with check (user_id = auth.uid());
