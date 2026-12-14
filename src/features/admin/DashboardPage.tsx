import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DollarSign, ShoppingBag, TrendingUp, Users } from 'lucide-react';
import {
  computeDashboardOverview,
  fetchAllGlobalCategories,
  fetchAllUsersInDb,
  fetchMerchantData,
  subscribeUserOrders,
} from '@/src/lib/firestoreDb';
import { formatBRL } from '@/src/lib/format';
import { useAuthStore } from '@/src/stores/authStore';
import type { Category, Order, Store } from '@/src/types/domain';
import { ShareMenuLinkBar } from './ShareMenuLinkBar';

const CHART_COLORS = ['#EA1D2C', '#18181B', '#0EA5E9', '#10B981', '#F59E0B', '#6366F1'];

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [customerCount, setCustomerCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);

    Promise.all([
      fetchMerchantData(user),
      fetchAllGlobalCategories(),
      user.role === 'admin' ? fetchAllUsersInDb() : Promise.resolve([]),
    ])
      .then(([merchantRes, catsRes, usersRes]) => {
        if (!active) return;
        setStores(merchantRes.stores);
        setCategories(catsRes);
        if (user.role === 'admin') {
          setCustomerCount(usersRes.filter((u) => u.role === 'cliente').length);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubOrders = subscribeUserOrders(user, (liveOrders) => {
      if (!active) return;
      setOrders(liveOrders);
      if (user.role !== 'admin') {
        const uniqueClients = new Set(liveOrders.map((o) => o.userId || o.clienteTelefone));
        setCustomerCount(uniqueClients.size);
      }
    });

    return () => {
      active = false;
      unsubOrders();
    };
  }, [user]);

  const data = useMemo(() => {
    if (loading) return null;
    return computeDashboardOverview(orders, stores, categories, customerCount);
  }, [loading, orders, stores, categories, customerCount]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
          Dashboard Geral
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Visão em tempo real de pedidos, faturamento e desempenho por categoria.
        </p>
      </div>

      <ShareMenuLinkBar stores={stores} />

      {loading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white dark:bg-zinc-900" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-zinc-500">
                <span className="text-xs font-bold uppercase tracking-wider">Pedidos Hoje</span>
                <ShoppingBag className="h-4 w-4 text-[#EA1D2C]" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-zinc-900 dark:text-white">
                {data.kpis.pedidosHoje}
              </p>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                {data.kpis.totalPedidos} pedidos acumulados
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-zinc-500">
                <span className="text-xs font-bold uppercase tracking-wider">Faturamento</span>
                <DollarSign className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-zinc-900 dark:text-white">
                {formatBRL(data.kpis.faturamentoTotal)}
              </p>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                Hoje: {formatBRL(data.kpis.faturamentoHoje)}
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-zinc-500">
                <span className="text-xs font-bold uppercase tracking-wider">Ticket Médio</span>
                <TrendingUp className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-zinc-900 dark:text-white">
                {formatBRL(data.kpis.ticketMedio)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">Média por pedido concluído</p>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-zinc-500">
                <span className="text-xs font-bold uppercase tracking-wider">Clientes</span>
                <Users className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-zinc-900 dark:text-white">
                {data.kpis.novosClientes}
              </p>
              <p className="mt-1 text-xs text-zinc-500">Base ativa no período</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Sales by period */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                Vendas nos Últimos 7 Dias (R$)
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.salesByDay}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                    <XAxis dataKey="dia" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip
                      formatter={(value) => formatBRL(Number(value ?? 0))}
                    />
                    <Bar dataKey="faturamento" name="Faturamento" fill="#EA1D2C" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Sales by Category */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                Vendas por Categoria
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.salesByCategory}
                      dataKey="receita"
                      nameKey="categoria"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {data.salesByCategory.map((_, index) => (
                        <Cell
                          key={index}
                          fill={CHART_COLORS[index % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => formatBRL(Number(value ?? 0))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs">
                {data.salesByCategory.map((c, idx) => (
                  <span key={c.categoria} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    {c.categoria}
                  </span>
                ))}
              </div>
            </section>

            {/* Top Selling Products */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-12 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                Produtos Mais Vendidos
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.topProducts} layout="vertical" margin={{ left: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                    <XAxis type="number" tick={{ fontSize: 12 }} />
                    <YAxis
                      type="category"
                      dataKey="nome"
                      width={170}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip />
                    <Bar dataKey="quantidade" name="Unidades" fill="#18181B" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
