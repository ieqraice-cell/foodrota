import type { OrderStatus, PaymentMethod, ProductTag } from '@/src/types/domain';

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const PRODUCT_TAG_META: Record<ProductTag, { label: string; colorClass: string }> = {
  vegetariano: {
    label: 'Vegetariano',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
  },
  vegano: {
    label: 'Vegano',
    colorClass: 'text-green-700 dark:text-green-400',
  },
  sem_gluten: {
    label: 'Sem glúten',
    colorClass: 'text-amber-700 dark:text-amber-400',
  },
  picante: {
    label: 'Picante',
    colorClass: 'text-red-700 dark:text-red-400',
  },
  novo: {
    label: 'Novo',
    colorClass: 'text-sky-700 dark:text-sky-400',
  },
  promocao: {
    label: 'Promoção',
    colorClass: 'text-[#EA1D2C] dark:text-rose-400',
  },
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; stepIndex: number; textClass: string; bgClass: string }
> = {
  recebido: {
    label: 'Pedido recebido',
    stepIndex: 0,
    textClass: 'text-sky-700 dark:text-sky-300',
    bgClass: 'bg-sky-50 dark:bg-sky-950/60',
  },
  preparando: {
    label: 'Em preparo',
    stepIndex: 1,
    textClass: 'text-amber-700 dark:text-amber-300',
    bgClass: 'bg-amber-50 dark:bg-amber-950/60',
  },
  saiu_entrega: {
    label: 'Saiu p/ entrega',
    stepIndex: 2,
    textClass: 'text-indigo-700 dark:text-indigo-300',
    bgClass: 'bg-indigo-50 dark:bg-indigo-950/60',
  },
  entregue: {
    label: 'Entregue',
    stepIndex: 3,
    textClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/60',
  },
  cancelado: {
    label: 'Cancelado',
    stepIndex: -1,
    textClass: 'text-red-700 dark:text-red-300',
    bgClass: 'bg-red-50 dark:bg-red-950/60',
  },
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX Instantâneo',
  cartao: 'Cartão de Crédito / Débito',
  dinheiro: 'Dinheiro na Entrega',
};

export function sanitizeHref(href: string | undefined): string {
  if (!href) return '/';
  const trimmed = href.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return trimmed;
  } catch {
    return '/';
  }
  return '/';
}
