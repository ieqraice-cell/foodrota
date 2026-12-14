-- RotaFood — Seed inicial para Supabase (14 Categorias, 3 Lojas, Categorias de Cardápio, 16 Produtos e Opcionais)

-- 14 Categorias Globais
insert into public.categories (id, nome, slug, icone, ordem, ativo) values
  ('10000000-0000-0000-0000-000000000001', 'Lanches / Fast Food', 'lanches', 'beef', 1, true),
  ('10000000-0000-0000-0000-000000000002', 'Pizzas', 'pizzas', 'pizza', 2, true),
  ('10000000-0000-0000-0000-000000000003', 'Japonesa / Sushi', 'japonesa', 'fish', 3, true),
  ('10000000-0000-0000-0000-000000000004', 'Brasileira / Comida Caseira', 'brasileira', 'utensils', 4, true),
  ('10000000-0000-0000-0000-000000000005', 'Açaí / Sorvetes', 'acai-sorvetes', 'ice-cream-cone', 5, true),
  ('10000000-0000-0000-0000-000000000006', 'Bebidas', 'bebidas', 'cup-soda', 6, true),
  ('10000000-0000-0000-0000-000000000007', 'Doces / Sobremesas', 'doces', 'cake-slice', 7, true),
  ('10000000-0000-0000-0000-000000000008', 'Saudável / Fitness', 'saudavel', 'salad', 8, true),
  ('10000000-0000-0000-0000-000000000009', 'Mercado / Conveniência', 'mercado', 'shopping-basket', 9, true),
  ('10000000-0000-0000-0000-000000000010', 'Farmácia', 'farmacia', 'pill', 10, true),
  ('10000000-0000-0000-0000-000000000011', 'Pet Shop', 'pet-shop', 'paw-print', 11, true),
  ('10000000-0000-0000-0000-000000000012', 'Padaria', 'padaria', 'croissant', 12, true),
  ('10000000-0000-0000-0000-000000000013', 'Churrasco', 'churrasco', 'flame', 13, true),
  ('10000000-0000-0000-0000-000000000014', 'Vegetariano / Vegano', 'vegetariano', 'leaf', 14, true)
on conflict (slug) do nothing;

-- 3 Lojas Iniciais
insert into public.stores (id, nome, slug, logo_url, banner_url, descricao, endereco, categoria_id, taxa_entrega, tempo_medio, avaliacao, total_avaliacoes, aberto, status) values
  (
    '20000000-0000-0000-0000-000000000001',
    'Chapa Nobre Burgers',
    'chapa-nobre-burgers',
    '/src/assets/images/burger_classic_smash_1795729144792.jpg',
    '/src/assets/images/hero_smash_burger_1795729144202.jpg',
    'Smash burgers prensados na hora, fritas crocantes e milkshakes artesanais.',
    'Rua Augusta, 1420 - Consolação, São Paulo - SP',
    '10000000-0000-0000-0000-000000000001',
    0.00,
    28,
    4.9,
    412,
    true,
    'aberta'
  ),
  (
    '20000000-0000-0000-0000-000000000002',
    'Napoli Forneria Artesanal',
    'napoli-forneria-artesanal',
    '/src/assets/images/pizza_margherita_craft_1796094269201.jpg',
    '/src/assets/images/pizza_pepperoni_hot_1796094269531.jpg',
    'Massa de fermentação natural 48h assada em forno a lenha e açaí premium de sobremesa.',
    'Alameda Lorena, 810 - Jardins, São Paulo - SP',
    '10000000-0000-0000-0000-000000000002',
    6.90,
    38,
    4.8,
    295,
    true,
    'aberta'
  ),
  (
    '20000000-0000-0000-0000-000000000003',
    'Kyoto Sushi & Bowls',
    'kyoto-sushi-bowls',
    '/src/assets/images/sushi_combo_salmon_1796094270594.jpg',
    '/src/assets/images/poke_bowl_fresh_1796094271257.jpg',
    'Peixes frescos selecionados diariamente, combinados de salmão e pokes autorais.',
    'Rua dos Pinheiros, 540 - Pinheiros, São Paulo - SP',
    '10000000-0000-0000-0000-000000000003',
    8.50,
    35,
    4.9,
    518,
    true,
    'aberta'
  )
on conflict (slug) do nothing;

-- Categorias internas das lojas
insert into public.store_categories (id, store_id, nome, ordem, ativo) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Smash Burgers', 1, true),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Acompanhamentos & Bebidas', 2, true),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'Pizzas Tradicionais & Especiais', 1, true),
  ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', 'Sobremesas & Açaí', 2, true),
  ('30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000003', 'Combinados de Sushi', 1, true),
  ('30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000003', 'Pokes & Bowls Saudáveis', 2, true)
on conflict do nothing;

-- 16 Produtos iniciais
insert into public.products (id, store_id, category_id, nome, descricao, foto_url, preco, preco_promo, disponivel, tempo_preparo, tags, ordem) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Clássico Duplo Smash', 'Dois discos de 90g prensados na chapa, queijo cheddar duplo, picles artesanal e molho da casa no pão brioche.', '/src/assets/images/burger_classic_smash_1795729144792.jpg', 34.90, 29.90, true, 18, array['promocao'], 1),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Ember Bacon Defumado', 'Blend angus 160g, bacon crocante caramelizado, cebola roxa tostada e maionese de alho negro.', '/src/assets/images/burger_bacon_ember_1795729145367.jpg', 39.90, null, true, 22, array['novo'], 2),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Crispy Chicken Hot', 'Sobrecoxa empanada na panko, coleslaw fresco, picles e glaze picante de mel com sriracha.', '/src/assets/images/burger_chicken_crispy_1795729145612.jpg', 33.90, null, true, 20, array['picante'], 3),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Portobello Veggie Burger', 'Cogumelo portobello grelhado com queijo prato, rúcula selvagem e aioli de ervas.', '/src/assets/images/burger_veggie_portobello_1795729146086.jpg', 35.90, null, true, 18, array['vegetariano'], 4),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Fritas Rústicas Crocantes', 'Porção de 280g de batatas cortadas à mão com alecrim e sal marinho.', '/src/assets/images/sides_crispy_fries_1795729146672.jpg', 19.90, 15.90, true, 12, array['vegano', 'sem_gluten', 'promocao'], 5),
  ('40000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Milkshake Caramelo Salgado 400ml', 'Sorvete artesanal batido com caramelo flor de sal e chantilly fresco.', '/src/assets/images/drink_craft_shake_1795729147200.jpg', 24.90, null, true, 10, array['vegetariano'], 6),
  ('40000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', 'Pizza Margherita Verace', 'Molho de tomate San Marzano, mussarela de búfala fior di latte, manjericão fresco e azeite extravirgem.', '/src/assets/images/pizza_margherita_craft_1796094269201.jpg', 64.90, 56.90, true, 28, array['vegetariano', 'promocao'], 1),
  ('40000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', 'Pizza Pepperoni Diavola', 'Pepperoni artesanal levemente picante, queijo mussarela e mel picante de flor de laranjeira.', '/src/assets/images/pizza_pepperoni_hot_1796094269531.jpg', 72.90, null, true, 30, array['picante', 'novo'], 2),
  ('40000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', 'Pizza Quattro Formaggi', 'Mussarela, gorgonzola dolce, parmesão 24 meses e provolone defumado.', '/src/assets/images/pizza_margherita_craft_1796094269201.jpg', 69.90, null, true, 28, array['vegetariano'], 3),
  ('40000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', 'Pizza Calabresa Artesanal', 'Calabresa curada fatiada fina, cebola roxa marinada e azeitonas pretas.', '/src/assets/images/pizza_pepperoni_hot_1796094269531.jpg', 62.90, null, true, 28, array[]::text[], 4),
  ('40000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000004', 'Tigela de Açaí Supremo 500ml', 'Açaí puro batido na hora com banana, morango, granola crocante e leite condensado opcional.', '/src/assets/images/acai_bowl_dessert_1796094270781.jpg', 28.90, 24.90, true, 10, array['vegano', 'sem_gluten', 'promocao'], 5),
  ('40000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000005', 'Combinado Kyoto Salmão 24 Peças', '8 sashimis de salmão, 6 niguiris, 6 uramakis philadelphia e 4 hossomakis.', '/src/assets/images/sushi_combo_salmon_1796094270594.jpg', 89.90, 79.90, true, 25, array['sem_gluten', 'promocao'], 1),
  ('40000000-0000-0000-0000-000000000013', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000005', 'Hot Roll Crispy 12 Peças', 'Salmão e cream cheese empanados com tarê artesanal e cebolinha fresca.', '/src/assets/images/sushi_combo_salmon_1796094270594.jpg', 44.90, null, true, 20, array['novo'], 2),
  ('40000000-0000-0000-0000-000000000014', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000006', 'Poke Salmão Tropical', 'Arroz gohan, salmão fresco em cubos, manga, edamame, abacate, gergelim e molho ponzu.', '/src/assets/images/poke_bowl_fresh_1796094271257.jpg', 49.90, null, true, 16, array['sem_gluten'], 3),
  ('40000000-0000-0000-0000-000000000015', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000006', 'Poke Veggie Tofu & Edamame', 'Mix de folhas e arroz integral, tofu grelhado ao gengibre, abacate, pepino sunomono e amêndoas.', '/src/assets/images/poke_bowl_fresh_1796094271257.jpg', 42.90, null, true, 15, array['vegano', 'vegetariano', 'sem_gluten'], 4),
  ('40000000-0000-0000-0000-000000000016', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000006', 'Bowl Açaí Fit Proteico 400ml', 'Açaí zero açúcar batido com whey isolado, morango e lascas de coco.', '/src/assets/images/acai_bowl_dessert_1796094270781.jpg', 31.90, null, true, 10, array['vegetariano', 'sem_gluten'], 5)
on conflict do nothing;
