export type UserRole = 'admin' | 'lojista' | 'cliente';

export type OrderStatus =
  | 'recebido'
  | 'preparando'
  | 'saiu_entrega'
  | 'entregue'
  | 'cancelado';

export type PaymentMethod = 'pix' | 'cartao' | 'dinheiro';

export type StoreStatus = 'aberta' | 'fechada' | 'pausada';

export type ProductTag =
  | 'vegetariano'
  | 'vegano'
  | 'sem_gluten'
  | 'picante'
  | 'novo'
  | 'promocao';

export interface User {
  id: string;
  nome: string;
  username?: string;
  email: string;
  role: UserRole;
  telefone: string;
  avatar?: string;
  bloqueado: boolean;
  createdAt: string;
}

export interface Address {
  id: string;
  userId: string;
  apelido: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  complemento?: string;
  padrao: boolean;
}

export interface Category {
  id: string;
  nome: string;
  slug: string;
  icone: string;
  imagemUrl?: string;
  ordem: number;
  ativo: boolean;
}

export interface StoreHours {
  abertura: string;
  fechamento: string;
}

export interface NeighborhoodDeliveryFee {
  bairro: string;
  taxa: number;
}

export interface Store {
  id: string;
  ownerId: string | null;
  nome: string;
  slug: string;
  logoUrl: string;
  bannerUrl: string;
  descricao: string;
  endereco: string;
  whatsapp?: string;
  categoriaId: string;
  categoriasIds?: string[];
  taxaEntrega: number;
  taxasPorBairro?: NeighborhoodDeliveryFee[];
  tempoMedio: number;
  avaliacao: number;
  totalAvaliacoes: number;
  aberto: boolean;
  status: StoreStatus;
  pagamentosAceitos: PaymentMethod[];
  horarioJson: StoreHours;
}

export interface StoreCategory {
  id: string;
  storeId: string;
  nome: string;
  ordem: number;
  ativo: boolean;
}

export interface ProductOptionItem {
  id: string;
  nome: string;
  preco: number;
}

export interface ProductOptionGroup {
  id: string;
  nome: string;
  obrigatorio: boolean;
  maxEscolhas: number;
  itens: ProductOptionItem[];
}

export interface Product {
  id: string;
  storeId: string;
  categoryId: string;
  nome: string;
  descricao: string;
  fotoUrl: string;
  preco: number;
  precoPromo?: number | null;
  disponivel: boolean;
  tempoPreparo: number;
  tags: ProductTag[];
  optionGroups: ProductOptionGroup[];
  ordem: number;
}

export interface SelectedOrderOption {
  groupId: string;
  groupName: string;
  itemId: string;
  nome: string;
  preco: number;
}

export interface OrderItem {
  id: string;
  productId: string;
  nomeSnapshot: string;
  fotoSnapshot?: string;
  quantidade: number;
  precoUnitario: number;
  opcionais: SelectedOrderOption[];
  observacao?: string;
}

export interface OrderAddressSnapshot {
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  complemento?: string;
}

export interface Order {
  id: string;
  codigo: string;
  userId: string | null;
  storeId: string;
  storeName: string;
  clienteNome: string;
  clienteTelefone: string;
  enderecoJson: OrderAddressSnapshot;
  status: OrderStatus;
  subtotal: number;
  taxaEntrega: number;
  total: number;
  formaPagamento: PaymentMethod;
  troco?: number | null;
  observacoes?: string;
  itens: OrderItem[];
  createdAt: string;
  updatedAt: string;
  reviewed?: boolean;
}

export interface Review {
  id: string;
  orderId: string;
  userId: string | null;
  storeId: string;
  clienteNome: string;
  nota: number;
  comentario: string;
  createdAt: string;
}

export interface PromoBanner {
  id: string;
  titulo: string;
  subtitulo: string;
  badge: string;
  ctaTexto: string;
  ctaLink: string;
  imagemUrl: string;
  corFundo: string;
  ativo: boolean;
  ordem: number;
}

export interface PlatformSettings {
  platformFeeRate: number;
  commissionRate: number;
  supportPhone: string;
  minOrderValue: number;
  banners: PromoBanner[];
}

export interface CartItem {
  cartItemId: string;
  productId: string;
  storeId: string;
  storeName: string;
  storeSlug: string;
  nome: string;
  fotoUrl: string;
  baseUnitPrice: number;
  quantidade: number;
  opcionais: SelectedOrderOption[];
  observacao: string;
}
