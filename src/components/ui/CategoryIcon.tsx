import {
  Beef,
  CakeSlice,
  Croissant,
  CupSoda,
  Fish,
  Flame,
  IceCreamCone,
  Leaf,
  PawPrint,
  Pill,
  Pizza,
  Salad,
  ShoppingBasket,
  Utensils,
} from 'lucide-react';

export const CATEGORY_ICON_OPTIONS = [
  { id: 'beef', label: 'Hambúrguer / Lanche' },
  { id: 'pizza', label: 'Pizza' },
  { id: 'fish', label: 'Japonesa / Peixes' },
  { id: 'utensils', label: 'Refeição / Caseira' },
  { id: 'ice-cream-cone', label: 'Açaí / Sorvete' },
  { id: 'cup-soda', label: 'Bebidas' },
  { id: 'cake-slice', label: 'Doces / Sobremesas' },
  { id: 'salad', label: 'Saudável / Salada' },
  { id: 'shopping-basket', label: 'Mercado' },
  { id: 'pill', label: 'Farmácia' },
  { id: 'paw-print', label: 'Pet Shop' },
  { id: 'croissant', label: 'Padaria' },
  { id: 'flame', label: 'Churrasco' },
  { id: 'leaf', label: 'Vegano / Natural' },
];

export function CategoryIcon({ name, className = 'h-5 w-5' }: { name: string; className?: string }) {
  switch (name) {
    case 'beef':
      return <Beef className={className} />;
    case 'pizza':
      return <Pizza className={className} />;
    case 'fish':
      return <Fish className={className} />;
    case 'ice-cream-cone':
      return <IceCreamCone className={className} />;
    case 'cup-soda':
      return <CupSoda className={className} />;
    case 'cake-slice':
      return <CakeSlice className={className} />;
    case 'salad':
      return <Salad className={className} />;
    case 'shopping-basket':
      return <ShoppingBasket className={className} />;
    case 'pill':
      return <Pill className={className} />;
    case 'paw-print':
      return <PawPrint className={className} />;
    case 'croissant':
      return <Croissant className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'leaf':
      return <Leaf className={className} />;
    case 'utensils':
    default:
      return <Utensils className={className} />;
  }
}
