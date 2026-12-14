import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Printer, X } from 'lucide-react';
import {
  fetchMerchantData,
  subscribeUserOrders,
  updateOrderStatusInDb,
} from '@/src/lib/firestoreDb';
import { formatBRL, formatDateTime, ORDER_STATUS_META, PAYMENT_LABELS } from '@/src/lib/format';
import { useAuthStore } from '@/src/stores/authStore';
import type { Order, OrderStatus, Store } from '@/src/types/domain';
import { useToast } from '@/src/components/ui/Toast';

export function OrdersManagementPage() {
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [autoPrint, setAutoPrint] = useState(false);

  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);
  const autoPrintRef = useRef(autoPrint);
  autoPrintRef.current = autoPrint;

  const triggerPrint = (order: Order) => {
    setPrintOrder(order);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    initialLoadedRef.current = false;
    seenIdsRef.current = new Set();

    fetchMerchantData(user)
      .then((res) => {
        if (active) setStores(res.stores);
      })
      .catch(() => {});

    const unsub = subscribeUserOrders(user, (liveOrders) => {
      if (!active) return;
      if (initialLoadedRef.current) {
        const newlyCreated = liveOrders.filter(
          (o) => !seenIdsRef.current.has(o.id) && o.status === 'recebido'
        );
        newlyCreated.forEach((o) => {
          showToast(`Novo pedido recebido: ${o.codigo}!`, 'info');
          if (autoPrintRef.current) {
            triggerPrint(o);
          }
        });
      }
      liveOrders.forEach((o) => seenIdsRef.current.add(o.id));
      initialLoadedRef.current = true;
      setOrders(liveOrders);
      setLoading(false);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [user, showToast]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (storeFilter !== 'all' && o.storeId !== storeFilter) return false;
      if (dateFilter && !o.createdAt.startsWith(dateFilter)) return false;
      return true;
    });
  }, [orders, statusFilter, storeFilter, dateFilter]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    try {
      await updateOrderStatusInDb(orderId, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o)));
      if (detailOrder?.id === orderId) {
        setDetailOrder({ ...detailOrder, status: nextStatus });
      }
      showToast('Status do pedido atualizado.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar status.', 'error');
    }
  };

  return (
    <>
      <div className="no-print space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
              Gerenciamento de Pedidos
            </h1>
            <p className="text-sm text-zinc-500">
              Acompanhe pedidos em tempo real, atualize etapas e imprima comandas.
            </p>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
            <input
              type="checkbox"
              checked={autoPrint}
              onChange={(e) => setAutoPrint(e.target.checked)}
              className="accent-[#EA1D2C]"
            />
            Impressão automática de novos pedidos
          </label>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtrar por status"
            className="h-9 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
          >
            <option value="all">Todos os status</option>
            <option value="recebido">Recebido</option>
            <option value="preparando">Em preparo</option>
            <option value="saiu_entrega">Saiu p/ entrega</option>
            <option value="entregue">Entregue</option>
            <option value="cancelado">Cancelado</option>
          </select>

          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            aria-label="Filtrar por loja"
            className="h-9 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
          >
            <option value="all">Todas as lojas</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filtrar por data"
            className="h-9 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
          />

          {(statusFilter !== 'all' || storeFilter !== 'all' || dateFilter) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setStoreFilter('all');
                setDateFilter('');
              }}
              className="text-xs font-bold text-[#EA1D2C] hover:underline"
            >
              Limpar filtros
            </button>
          )}
        </div>

        {/* Orders Table */}
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          {loading ? (
            <div className="h-48 animate-pulse p-6" />
          ) : filteredOrders.length === 0 ? (
            <p className="p-10 text-center text-sm text-zinc-500">
              Nenhum pedido encontrado para os filtros aplicados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
                  <tr>
                    <th className="px-4 py-3">Código</th>
                    <th className="px-4 py-3">Loja</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold">
                        {order.codigo}
                        <div className="font-sans text-[11px] font-normal text-zinc-400">
                          {formatDateTime(order.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">{order.storeName}</td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold">{order.clienteNome}</p>
                        <p className="text-zinc-400">{order.clienteTelefone}</p>
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">
                        {formatBRL(order.total)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Alterar status do pedido ${order.codigo}`}
                          value={order.status}
                          onChange={(e) =>
                            void handleStatusChange(order.id, e.target.value as OrderStatus)
                          }
                          className={`rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-bold dark:border-zinc-700 ${
                            ORDER_STATUS_META[order.status].bgClass
                          } ${ORDER_STATUS_META[order.status].textClass}`}
                        >
                          <option value="recebido">Recebido</option>
                          <option value="preparando">Em preparo</option>
                          <option value="saiu_entrega">Saiu p/ entrega</option>
                          <option value="entregue">Entregue</option>
                          <option value="cancelado">Cancelado</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailOrder(order)}
                            title="Detalhes do pedido"
                            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerPrint(order)}
                            title="Imprimir comanda/cupom"
                            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Order Details Modal */}
        {detailOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold">
                  Comanda {detailOrder.codigo} — {detailOrder.storeName}
                </h2>
                <button
                  type="button"
                  onClick={() => setDetailOrder(null)}
                  className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
                <p>
                  <strong>Cliente:</strong> {detailOrder.clienteNome} · {detailOrder.clienteTelefone}
                </p>
                <p>
                  <strong>Endereço:</strong> {detailOrder.enderecoJson.rua},{' '}
                  {detailOrder.enderecoJson.numero} — {detailOrder.enderecoJson.bairro},{' '}
                  {detailOrder.enderecoJson.cidade}/{detailOrder.enderecoJson.uf}
                </p>
                <p>
                  <strong>Pagamento:</strong> {PAYMENT_LABELS[detailOrder.formaPagamento]}
                  {detailOrder.troco ? ` (Troco p/ ${formatBRL(detailOrder.troco)})` : ''}
                </p>
              </div>

              <div className="mt-4 divide-y divide-zinc-100 border-y border-zinc-200 py-2 dark:divide-zinc-800 dark:border-zinc-800">
                {detailOrder.itens.map((it) => (
                  <div key={it.id} className="flex justify-between py-2 text-sm">
                    <div>
                      <p className="font-semibold">
                        {it.quantidade}x {it.nomeSnapshot}
                      </p>
                      {it.opcionais.length > 0 && (
                        <p className="text-xs text-zinc-500">
                          {it.opcionais.map((o) => o.nome).join(', ')}
                        </p>
                      )}
                      {it.observacao && (
                        <p className="text-xs italic text-zinc-500">Obs: {it.observacao}</p>
                      )}
                    </div>
                    <span className="font-bold tabular-nums">
                      {formatBRL(it.precoUnitario * it.quantidade)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between">
                <span className="text-base font-extrabold tabular-nums">
                  Total: {formatBRL(detailOrder.total)}
                </span>
                <button
                  type="button"
                  onClick={() => triggerPrint(detailOrder)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-900"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir Cupom
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Printable Receipt / Comanda */}
      {printOrder && (
        <div className="print-only hidden p-6 font-mono text-xs text-black">
          <h1 className="text-base font-bold">ROTAFOOD — COMANDA {printOrder.codigo}</h1>
          <p>{printOrder.storeName}</p>
          <p>{formatDateTime(printOrder.createdAt)}</p>
          <hr className="my-2 border-black" />
          <p>Cliente: {printOrder.clienteNome}</p>
          <p>Tel: {printOrder.clienteTelefone}</p>
          <p>
            End: {printOrder.enderecoJson.rua}, {printOrder.enderecoJson.numero} -{' '}
            {printOrder.enderecoJson.bairro}
          </p>
          {printOrder.enderecoJson.complemento && <p>Comp: {printOrder.enderecoJson.complemento}</p>}
          <hr className="my-2 border-black" />
          {printOrder.itens.map((it) => (
            <div key={it.id} className="mb-1 flex justify-between">
              <span>
                {it.quantidade}x {it.nomeSnapshot}
                {it.opcionais.length > 0
                  ? ` (${it.opcionais.map((o) => o.nome).join(', ')})`
                  : ''}
              </span>
              <span>{formatBRL(it.precoUnitario * it.quantidade)}</span>
            </div>
          ))}
          <hr className="my-2 border-black" />
          <p>Subtotal: {formatBRL(printOrder.subtotal)}</p>
          <p>Taxa Entrega: {formatBRL(printOrder.taxaEntrega)}</p>
          <p className="text-sm font-bold">TOTAL: {formatBRL(printOrder.total)}</p>
          <p>Pagamento: {PAYMENT_LABELS[printOrder.formaPagamento]}</p>
          {printOrder.troco && <p>Troco para: {formatBRL(printOrder.troco)}</p>}
        </div>
      )}
    </>
  );
}
