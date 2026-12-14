import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CartItem, Product, SelectedOrderOption, Store } from '@/src/types/domain';

interface PendingCartAddition {
  store: Store;
  product: Product;
  quantidade: number;
  opcionais: SelectedOrderOption[];
  observacao: string;
}

interface CartState {
  storeId: string | null;
  storeName: string;
  storeSlug: string;
  storeWhatsapp: string;
  taxaEntrega: number;
  items: CartItem[];
  drawerOpen: boolean;
  pendingConflict: PendingCartAddition | null;
  openDrawer: () => void;
  closeDrawer: () => void;
  setStoreWhatsapp: (whatsapp: string) => void;
  addItem: (
    store: Store,
    product: Product,
    quantidade: number,
    opcionais: SelectedOrderOption[],
    observacao: string
  ) => 'added' | 'conflict';
  confirmReplaceCart: () => void;
  cancelReplaceCart: () => void;
  updateQty: (cartItemId: string, delta: number) => void;
  removeItem: (cartItemId: string) => void;
  clearCart: () => void;
}

function buildCartItem(
  store: Store,
  product: Product,
  quantidade: number,
  opcionais: SelectedOrderOption[],
  observacao: string
): CartItem {
  const activeBase =
    typeof product.precoPromo === 'number' &&
    product.precoPromo >= 0 &&
    product.precoPromo < product.preco
      ? product.precoPromo
      : product.preco;
  const optionsSum = opcionais.reduce((acc, opt) => acc + opt.preco, 0);
  const optionKey = opcionais
    .map((o) => o.itemId)
    .sort()
    .join(',');
  const cartItemId = `${product.id}__${optionKey}__${observacao.trim()}`;

  return {
    cartItemId,
    productId: product.id,
    storeId: store.id,
    storeName: store.nome,
    storeSlug: store.slug,
    nome: product.nome,
    fotoUrl: product.fotoUrl,
    baseUnitPrice: Math.round((activeBase + optionsSum) * 100) / 100,
    quantidade,
    opcionais,
    observacao: observacao.trim(),
  };
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      storeId: null,
      storeName: '',
      storeSlug: '',
      storeWhatsapp: '',
      taxaEntrega: 0,
      items: [],
      drawerOpen: false,
      pendingConflict: null,
      openDrawer: () => set({ drawerOpen: true }),
      closeDrawer: () => set({ drawerOpen: false }),
      setStoreWhatsapp: (storeWhatsapp) => set({ storeWhatsapp }),
      addItem: (store, product, quantidade, opcionais, observacao) => {
        const state = get();
        if (state.storeId && state.storeId !== store.id && state.items.length > 0) {
          set({
            pendingConflict: { store, product, quantidade, opcionais, observacao },
          });
          return 'conflict';
        }

        const newItem = buildCartItem(store, product, quantidade, opcionais, observacao);
        const existingIndex = state.items.findIndex(
          (it) => it.cartItemId === newItem.cartItemId
        );
        const nextItems = [...state.items];
        if (existingIndex >= 0) {
          nextItems[existingIndex] = {
            ...nextItems[existingIndex],
            quantidade: nextItems[existingIndex].quantidade + quantidade,
          };
        } else {
          nextItems.push(newItem);
        }

        set({
          storeId: store.id,
          storeName: store.nome,
          storeSlug: store.slug,
          storeWhatsapp: store.whatsapp || '',
          taxaEntrega: store.taxaEntrega,
          items: nextItems,
          drawerOpen: true,
        });
        return 'added';
      },
      confirmReplaceCart: () => {
        const conflict = get().pendingConflict;
        if (!conflict) return;
        const newItem = buildCartItem(
          conflict.store,
          conflict.product,
          conflict.quantidade,
          conflict.opcionais,
          conflict.observacao
        );
        set({
          storeId: conflict.store.id,
          storeName: conflict.store.nome,
          storeSlug: conflict.store.slug,
          storeWhatsapp: conflict.store.whatsapp || '',
          taxaEntrega: conflict.store.taxaEntrega,
          items: [newItem],
          pendingConflict: null,
          drawerOpen: true,
        });
      },
      cancelReplaceCart: () => set({ pendingConflict: null }),
      updateQty: (cartItemId, delta) => {
        set((state) => {
          const next = state.items
            .map((it) =>
              it.cartItemId === cartItemId
                ? { ...it, quantidade: it.quantidade + delta }
                : it
            )
            .filter((it) => it.quantidade > 0);
          return {
            items: next,
            ...(next.length === 0
              ? { storeId: null, storeName: '', storeSlug: '', storeWhatsapp: '', taxaEntrega: 0 }
              : {}),
          };
        });
      },
      removeItem: (cartItemId) => {
        set((state) => {
          const next = state.items.filter((it) => it.cartItemId !== cartItemId);
          return {
            items: next,
            ...(next.length === 0
              ? { storeId: null, storeName: '', storeSlug: '', storeWhatsapp: '', taxaEntrega: 0 }
              : {}),
          };
        });
      },
      clearCart: () =>
        set({
          storeId: null,
          storeName: '',
          storeSlug: '',
          storeWhatsapp: '',
          taxaEntrega: 0,
          items: [],
          pendingConflict: null,
        }),
    }),
    {
      name: 'rotafood-cart-v1',
      partialize: (state) => ({
        storeId: state.storeId,
        storeName: state.storeName,
        storeSlug: state.storeSlug,
        storeWhatsapp: state.storeWhatsapp,
        taxaEntrega: state.taxaEntrega,
        items: state.items,
      }),
    }
  )
);
