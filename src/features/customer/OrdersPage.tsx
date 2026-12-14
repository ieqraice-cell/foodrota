import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, LogIn, Package, Search } from 'lucide-react';
import { subscribeUserOrders } from '@/src/lib/firestoreDb';
import { formatBRL, formatDateTime, ORDER_STATUS_META } from '@/src/lib/format';
import { useAuthStore } from '@/src/stores/authStore';
import type { Order } from '@/src/types/domain';
import { Navbar } from '@/src/components/layout/Navbar';
import { Footer } from '@/src/components/layout/Footer';
import { useToast } from '@/src/components/ui/Toast';

export function OrdersPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const authReady = useAuthStore((s) => s.authReady);
  const user = useAuthStore((s) => s.user);
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [lookupCode, setLookupCode] = useState('');

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsub = subscribeUserOrders(user, (list) => {
      setOrders(list);
      setLoading(false);
    });
    return () => unsub();
  }, [authReady, user]);

  const handleSignIn = async () => {
    try {
      await loginWithGoogle();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao entrar com Google.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10]">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
            Meus Pedidos
          </h1>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (lookupCode.trim()) {
                navigate(`/pedidos/${encodeURIComponent(lookupCode.trim())}`);
              }
            }}
            className="flex gap-2"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder="Rastrear código (ex: RF-1044)"
                className="h-10 rounded-xl border border-zinc-200 bg-white pl-9 pr-3 text-sm focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-zinc-900 px-4 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
            >
              Buscar
            </button>
          </form>
        </div>

        {loading || !authReady ? (
          <div className="mt-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-white dark:bg-zinc-900" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <Package className="mx-auto h-10 w-10 text-zinc-400" />
            <p className="mt-3 font-display text-base font-bold text-zinc-900 dark:text-white">
              {user ? 'Nenhum pedido realizado ainda' : 'Entre para acompanhar seus pedidos'}
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              {user
                ? 'Faça seu primeiro pedido no cardápio da loja.'
                : 'Entre com sua conta Google para ver seu histórico completo e acompanhar entregas em tempo real.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {!user && (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  <LogIn className="h-4 w-4" />
                  Entrar com Google
                </button>
              )}
              <Link
                to="/"
                className="rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white"
              >
                Ver Cardápio
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {orders.map((order) => (
              <Link
                key={order.id}
                to={`/pedidos/${order.id}`}
                className="flex items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-zinc-500">
                      {order.codigo}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                        ORDER_STATUS_META[order.status].bgClass
                      } ${ORDER_STATUS_META[order.status].textClass}`}
                    >
                      {ORDER_STATUS_META[order.status].label}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-base font-bold text-zinc-900 dark:text-white">
                    {order.storeName}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {formatDateTime(order.createdAt)} · {order.itens.length}{' '}
                    {order.itens.length === 1 ? 'item' : 'itens'}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-base font-extrabold tabular-nums text-zinc-900 dark:text-white">
                    {formatBRL(order.total)}
                  </span>
                  <ArrowRight className="h-4 w-4 text-zinc-400" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
