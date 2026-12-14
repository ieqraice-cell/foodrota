import type { ProductOptionGroup } from '@/src/types/domain';

export interface CategoryPackPreset {
  id: string;
  label: string;
  subtitle: string;
  categories: string[];
}

export const CATEGORY_PACK_PRESETS: CategoryPackPreset[] = [
  {
    id: 'hamburgueria',
    label: 'Hamburgueria',
    subtitle: 'Smash, artesanais, combos e porções',
    categories: [
      'Mais Pedidos',
      'Combos & Promoções',
      'Smash Burgers',
      'Burgers Artesanais',
      'Porções & Fritas',
      'Molhos da Casa',
      'Bebidas Geladas',
      'Milkshakes & Sobremesas',
    ],
  },
  {
    id: 'pizzaria',
    label: 'Pizzaria',
    subtitle: 'Tradicionais, especiais, doces e bebidas',
    categories: [
      'Mais Pedidos',
      'Combos Família',
      'Pizzas Tradicionais',
      'Pizzas Especiais',
      'Pizzas Doces',
      'Calzones & Esfihas',
      'Bebidas & Refrigerantes',
    ],
  },
  {
    id: 'japones',
    label: 'Japonês & Poke',
    subtitle: 'Combos, temakis, sashimi e pokes',
    categories: [
      'Mais Pedidos',
      'Combos de Sushi',
      'Temakis',
      'Hots & Especiais',
      'Sashimi & Niguiri',
      'Pokes',
      'Bebidas',
    ],
  },
  {
    id: 'marmitaria',
    label: 'Marmitaria & Caseira',
    subtitle: 'Pratos feitos, marmitas e acompanhamentos',
    categories: [
      'Mais Pedidos',
      'Marmitas Tradicionais',
      'Pratos Executivos',
      'Grelhados',
      'Guarnições Extras',
      'Bebidas',
      'Sobremesas',
    ],
  },
  {
    id: 'acai',
    label: 'Açaí & Doceria',
    subtitle: 'Copos, barcas, sorvetes e doces',
    categories: [
      'Mais Pedidos',
      'Açaí no Copo',
      'Barcas & Combos',
      'Sorvetes & Milkshakes',
      'Doces & Bolos',
      'Bebidas',
    ],
  },
  {
    id: 'cafeteria',
    label: 'Cafeteria & Padaria',
    subtitle: 'Cafés, salgados, lanches e bolos',
    categories: [
      'Mais Pedidos',
      'Cafés Especiais',
      'Salgados & Folhados',
      'Sanduíches Naturais',
      'Bolos & Tortas',
      'Sucos & Bebidas',
    ],
  },
];

export const QUICK_CATEGORY_SUGGESTIONS: string[] = [
  'Mais Pedidos',
  'Combos & Promoções',
  'Destaques da Casa',
  'Porções & Acompanhamentos',
  'Opções Vegetarianas',
  'Bebidas Geladas',
  'Sobremesas',
  'Molhos & Extras',
];

export interface CuratedFoodPhoto {
  label: string;
  url: string;
}

export const CURATED_FOOD_PHOTOS: CuratedFoodPhoto[] = [
  {
    label: 'Smash Clássico',
    url: '/src/assets/images/burger_classic_smash_1795729144792.jpg',
  },
  {
    label: 'Burger Bacon',
    url: '/src/assets/images/burger_bacon_ember_1795729145367.jpg',
  },
  {
    label: 'Frango Crispy',
    url: '/src/assets/images/burger_chicken_crispy_1795729145612.jpg',
  },
  {
    label: 'Burger Veggie',
    url: '/src/assets/images/burger_veggie_portobello_1795729146086.jpg',
  },
  {
    label: 'Fritas Crocantes',
    url: '/src/assets/images/sides_crispy_fries_1795729146672.jpg',
  },
  {
    label: 'Milkshake',
    url: '/src/assets/images/drink_craft_shake_1795729147200.jpg',
  },
  {
    label: 'Pizza Margherita',
    url: '/src/assets/images/pizza_margherita_craft_1796094269201.jpg',
  },
  {
    label: 'Pizza Pepperoni',
    url: '/src/assets/images/pizza_pepperoni_hot_1796094269531.jpg',
  },
  {
    label: 'Combo Sushi',
    url: '/src/assets/images/sushi_combo_salmon_1796094270594.jpg',
  },
  {
    label: 'Poke Fresco',
    url: '/src/assets/images/poke_bowl_fresh_1796094271257.jpg',
  },
  {
    label: 'Bowl de Açaí',
    url: '/src/assets/images/acai_bowl_dessert_1796094270781.jpg',
  },
  {
    label: 'Prato na Brasa',
    url: '/src/assets/images/craft_kitchen_grill_1795729147483.jpg',
  },
];

export interface OptionGroupPreset {
  id: string;
  label: string;
  build: () => ProductOptionGroup;
}

export const OPTION_GROUP_PRESETS: OptionGroupPreset[] = [
  {
    id: 'adicionais-burger',
    label: '+ Adicionais',
    build: () => {
      const ts = Date.now();
      return {
        id: `og-${ts}`,
        nome: 'Adicionais Extras',
        obrigatorio: false,
        maxEscolhas: 4,
        itens: [
          { id: `opt-${ts}-1`, nome: 'Bacon Crocante', preco: 5.0 },
          { id: `opt-${ts}-2`, nome: 'Cheddar Cremoso', preco: 4.5 },
          { id: `opt-${ts}-3`, nome: 'Hambúrguer Extra 150g', preco: 9.0 },
          { id: `opt-${ts}-4`, nome: 'Cebola Caramelizada', preco: 3.5 },
        ],
      };
    },
  },
  {
    id: 'ponto-carne',
    label: '+ Ponto da Carne',
    build: () => {
      const ts = Date.now();
      return {
        id: `og-${ts}`,
        nome: 'Ponto da Carne',
        obrigatorio: true,
        maxEscolhas: 1,
        itens: [
          { id: `opt-${ts}-1`, nome: 'Mal passado', preco: 0 },
          { id: `opt-${ts}-2`, nome: 'Ao ponto', preco: 0 },
          { id: `opt-${ts}-3`, nome: 'Bem passado', preco: 0 },
        ],
      };
    },
  },
  {
    id: 'tamanho',
    label: '+ Tamanho',
    build: () => {
      const ts = Date.now();
      return {
        id: `og-${ts}`,
        nome: 'Escolha o Tamanho',
        obrigatorio: true,
        maxEscolhas: 1,
        itens: [
          { id: `opt-${ts}-1`, nome: 'Individual', preco: 0 },
          { id: `opt-${ts}-2`, nome: 'Médio', preco: 8.0 },
          { id: `opt-${ts}-3`, nome: 'Grande / Família', preco: 16.0 },
        ],
      };
    },
  },
  {
    id: 'borda-pizza',
    label: '+ Borda Recheada',
    build: () => {
      const ts = Date.now();
      return {
        id: `og-${ts}`,
        nome: 'Borda da Pizza',
        obrigatorio: true,
        maxEscolhas: 1,
        itens: [
          { id: `opt-${ts}-1`, nome: 'Borda Tradicional', preco: 0 },
          { id: `opt-${ts}-2`, nome: 'Borda de Catupiry', preco: 9.0 },
          { id: `opt-${ts}-3`, nome: 'Borda de Cheddar', preco: 9.0 },
          { id: `opt-${ts}-4`, nome: 'Borda de Chocolate', preco: 10.0 },
        ],
      };
    },
  },
  {
    id: 'bebida-combo',
    label: '+ Bebida do Combo',
    build: () => {
      const ts = Date.now();
      return {
        id: `og-${ts}`,
        nome: 'Escolha a Bebida',
        obrigatorio: true,
        maxEscolhas: 1,
        itens: [
          { id: `opt-${ts}-1`, nome: 'Coca-Cola Lata 350ml', preco: 0 },
          { id: `opt-${ts}-2`, nome: 'Guaraná Antarctica 350ml', preco: 0 },
          { id: `opt-${ts}-3`, nome: 'Suco Natural 300ml', preco: 3.0 },
          { id: `opt-${ts}-4`, nome: 'Água sem Gás 500ml', preco: 0 },
        ],
      };
    },
  },
  {
    id: 'remover',
    label: '+ Retirar Ingredientes',
    build: () => {
      const ts = Date.now();
      return {
        id: `og-${ts}`,
        nome: 'Retirar algum ingrediente?',
        obrigatorio: false,
        maxEscolhas: 4,
        itens: [
          { id: `opt-${ts}-1`, nome: 'Sem Cebola', preco: 0 },
          { id: `opt-${ts}-2`, nome: 'Sem Tomate', preco: 0 },
          { id: `opt-${ts}-3`, nome: 'Sem Picles', preco: 0 },
          { id: `opt-${ts}-4`, nome: 'Sem Molho', preco: 0 },
        ],
      };
    },
  },
];
