import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { fetchStoreBySlugOrId } from '@/src/lib/firestoreDb';
import { buildWhatsAppOrderUrl, formatWhatsAppCartMessage } from '@/src/lib/whatsapp';
import { useAuthStore } from '@/src/stores/authStore';
import { useCartStore } from '@/src/stores/cartStore';
import { formatBRL } from '@/src/lib/format';
import { ResilientImage } from '@/src/components/ui/ResilientImage';

export function CartDrawer() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const location = useLocation();
  const {
    storeName,
    storeSlug,
    storeWhatsapp,
    taxaEntrega,
    items,
    drawerOpen,
    pendingConflict,
    closeDrawer,
    setStoreWhatsapp,
    updateQty,
    removeItem,
    clearCart,
    confirmReplaceCart,
    cancelReplaceCart,
  } = useCartStore();

  useEffect(() => {
    if (!drawerOpen || !storeSlug || storeWhatsapp) return;
    fetchStoreBySlugOrId(storeSlug)
      .then((res) => {
        if (res?.store?.whatsapp) {
          setStoreWhatsapp(res.store.whatsapp);
        }
      })
      .catch(() => {});
  }, [drawerOpen, storeSlug, storeWhatsapp, setStoreWhatsapp]);

  const subtotal = items.reduce((acc, it) => acc + it.baseUnitPrice * it.quantidade, 0);
  const total = items.length > 0 ? subtotal + taxaEntrega : 0;

  const whatsappUrl =
    items.length > 0
      ? buildWhatsAppOrderUrl(
          storeWhatsapp,
          formatWhatsAppCartMessage({
            storeName,
            items,
            subtotal,
            taxaEntrega,
            total,
          })
        )
      : null;

  if (user?.role === 'admin') return null;

  return (
    <>
      <AnimatePresence>
        {drawerOpen && (
          <div className="no-print fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeDrawer}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />

            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-zinc-900"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
                <div>
                  <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                    Sua Sacola
                  </h2>
                  {storeName && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawer();
                        if (storeSlug) {
                          const targetPrefix = location.pathname.startsWith('/cardapio/')
                            ? '/cardapio'
                            : '/loja';
                          navigate(`${targetPrefix}/${storeSlug}`);
                        }
                      }}
                      className="text-xs font-semibold text-[#EA1D2C] hover:underline"
                    >
                      {storeName}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Fechar sacola"
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4">
                {items.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
                      <ShoppingBag className="h-8 w-8" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-zinc-900 dark:text-white">
                      Sua sacola está vazia
                    </h3>
                    <p className="mt-1 max-w-xs text-sm text-zinc-500 dark:text-zinc-400">
                      Escolha uma loja no catálogo e adicione itens para começar seu pedido.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {items.map((item) => (
                      <div key={item.cartItemId} className="flex gap-3 py-3.5">
                        <ResilientImage
                          src={item.fotoUrl}
                          alt={item.nome}
                          className="h-16 w-16 shrink-0 rounded-xl object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {item.nome}
                            </p>
                            <button
                              type="button"
                              onClick={() => removeItem(item.cartItemId)}
                              aria-label={`Remover ${item.nome}`}
                              className="text-zinc-400 hover:text-[#EA1D2C]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          {item.opcionais.length > 0 && (
                            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                              {item.opcionais.map((o) => o.nome).join(', ')}
                            </p>
                          )}

                          {item.observacao && (
                            <p className="mt-0.5 text-xs italic text-zinc-500 dark:text-zinc-400">
                              Obs: {item.observacao}
                            </p>
                          )}

                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-sm font-bold tabular-nums text-zinc-900 dark:text-white">
                              {formatBRL(item.baseUnitPrice * item.quantidade)}
                            </span>

                            <div className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 py-1 dark:border-zinc-700 dark:bg-zinc-800">
                              <button
                                type="button"
                                onClick={() => updateQty(item.cartItemId, -1)}
                                aria-label="Diminuir quantidade"
                                className="rounded p-0.5 text-zinc-600 hover:text-[#EA1D2C] dark:text-zinc-300"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-5 text-center text-xs font-bold tabular-nums">
                                {item.quantidade}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQty(item.cartItemId, 1)}
                                aria-label="Aumentar quantidade"
                                className="rounded p-0.5 text-zinc-600 hover:text-[#EA1D2C] dark:text-zinc-300"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {items.length > 0 && (
                <div className="border-t border-zinc-200 bg-zinc-50 px-5 py-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{formatBRL(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                      <span>Taxa de entrega</span>
                      <span className="tabular-nums font-medium">
                        {taxaEntrega === 0 ? 'Grátis' : formatBRL(taxaEntrega)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-bold text-zinc-900 dark:border-zinc-800 dark:text-white">
                      <span>Total</span>
                      <span className="tabular-nums">{formatBRL(total)}</span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={clearCart}
                        className="rounded-xl border border-zinc-200 px-3 py-3 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        Limpar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeDrawer();
                          navigate('/checkout');
                        }}
                        className="flex-1 rounded-xl bg-[#EA1D2C] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#c81623]"
                      >
                        Ir para o Checkout
                      </button>
                    </div>

                    {whatsappUrl && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#1ebe5d]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Pedir pelo WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Multi-store conflict confirmation modal */}
      {pendingConflict && (
        <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
            <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
              Trocar de loja na sacola?
            </h3>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Você já possui itens de <strong>{storeName}</strong> na sacola. Deseja limpar a sacola atual para adicionar itens de{' '}
              <strong>{pendingConflict.store.nome}</strong>?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={cancelReplaceCart}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300"
              >
                Manter atual
              </button>
              <button
                type="button"
                onClick={confirmReplaceCart}
                className="rounded-xl bg-[#EA1D2C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#c81623]"
              >
                Sim, trocar loja
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
