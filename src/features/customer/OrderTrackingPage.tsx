import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  LogIn,
  MapPin,
  MessageCircle,
  Receipt,
  Star,
} from 'lucide-react';
import {
  fetchOrderByIdOrCode,
  fetchStoreBySlugOrId,
  submitOrderReviewInDb,
  subscribeOrderById,
} from '@/src/lib/firestoreDb';
import { formatBRL, formatDateTime, ORDER_STATUS_META, PAYMENT_LABELS } from '@/src/lib/format';
import { buildWhatsAppOrderUrl, formatWhatsAppPlacedOrderMessage } from '@/src/lib/whatsapp';
import { useAuthStore } from '@/src/stores/authStore';
import type { Order } from '@/src/types/domain';
import { Navbar } from '@/src/components/layout/Navbar';
import { Footer } from '@/src/components/layout/Footer';
import { useToast } from '@/src/components/ui/Toast';

const STEPS = [
  { key: 'recebido', label: 'Recebido', icon: Receipt },
  { key: 'preparando', label: 'Preparando', icon: ChefHat },
  { key: 'saiu_entrega', label: 'Saiu p/ entrega', icon: Bike },
  { key: 'entregue', label: 'Entregue', icon: CheckCircle2 },
] as const;

export function OrderTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const authReady = useAuthStore((s) => s.authReady);
  const user = useAuthStore((s) => s.user);
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const [order, setOrder] = useState<Order | null>(null);
  const [storeWhatsapp, setStoreWhatsapp] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nota, setNota] = useState(5);
  const [comentario, setComentario] = useState('');
  const [reviewSending, setReviewSending] = useState(false);
  const lastStatusRef = useRef<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!id) {
      setLoading(false);
      setError('Pedido não encontrado.');
      return;
    }
    if (!user) {
      setLoading(false);
      return;
    }

    let active = true;
    let unsub: (() => void) | undefined;
    setLoading(true);

    fetchOrderByIdOrCode(id, user)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setError('Pedido não encontrado para esta conta.');
          setLoading(false);
          return;
        }
        lastStatusRef.current = found.status;
        setOrder(found);
        setError('');
        setLoading(false);

        fetchStoreBySlugOrId(found.storeId)
          .then((storeRes) => {
            if (active && storeRes?.store?.whatsapp) {
              setStoreWhatsapp(storeRes.store.whatsapp);
            }
          })
          .catch(() => {});

        unsub = subscribeOrderById(found.id, (updated) => {
          if (!active || !updated) return;
          if (lastStatusRef.current && lastStatusRef.current !== updated.status) {
            showToast(`Status atualizado: ${ORDER_STATUS_META[updated.status].label}`, 'info');
          }
          lastStatusRef.current = updated.status;
          setOrder(updated);
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Pedido não encontrado.');
        setLoading(false);
      });

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [authReady, id, user, showToast]);

  const handleReview = async () => {
    if (!order || !user) return;
    setReviewSending(true);
    try {
      await submitOrderReviewInDb(order, user, nota, comentario);
      setOrder({ ...order, reviewed: true });
      showToast('Obrigado pela sua avaliação!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao enviar avaliação.', 'error');
    } finally {
      setReviewSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10]">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        <Link
          to="/pedidos"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-600 hover:text-[#EA1D2C] dark:text-zinc-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Todos os pedidos
        </Link>

        {loading || !authReady ? (
          <div className="mt-5 h-72 animate-pulse rounded-2xl bg-white dark:bg-zinc-900" />
        ) : !user ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="font-display text-lg font-bold text-zinc-900 dark:text-white">
              Entre para acompanhar seu pedido
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              Por segurança, seus dados de entrega ficam visíveis apenas na sua conta Google.
            </p>
            <button
              type="button"
              onClick={() => void loginWithGoogle()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#c81623]"
            >
              <LogIn className="h-4 w-4" />
              Entrar com Google
            </button>
          </div>
        ) : error || !order ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="font-display text-lg font-bold">{error || 'Pedido não encontrado'}</p>
            <Link
              to="/"
              className="mt-4 inline-block rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white"
            >
              Voltar ao Cardápio
            </Link>
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {/* Live Tracking Card */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-bold text-zinc-500">
                    PEDIDO {order.codigo}
                  </span>
                  <h1 className="mt-1 font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
                    {order.storeName}
                  </h1>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-zinc-500">
                    <Clock className="h-3.5 w-3.5" />
                    Realizado em {formatDateTime(order.createdAt)}
                  </p>
                </div>

                <span
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold uppercase tracking-wide ${
                    ORDER_STATUS_META[order.status].bgClass
                  } ${ORDER_STATUS_META[order.status].textClass}`}
                >
                  {ORDER_STATUS_META[order.status].label}
                </span>
              </div>

              {order.status !== 'cancelado' && (
                <div className="mt-8 grid grid-cols-4 gap-2">
                  {STEPS.map((step, idx) => {
                    const currentIdx = ORDER_STATUS_META[order.status].stepIndex;
                    const done = idx <= currentIdx;
                    const Icon = step.icon;
                    return (
                      <div key={step.key} className="text-center">
                        <div
                          className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full border-2 transition-colors ${
                            done
                              ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-400 dark:border-zinc-700 dark:bg-zinc-800'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <p
                          className={`mt-2 text-xs font-semibold ${
                            done
                              ? 'text-zinc-900 dark:text-white'
                              : 'text-zinc-400 dark:text-zinc-500'
                          }`}
                        >
                          {step.label}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Order Items & Delivery Info */}
            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                  Itens do Pedido
                </h2>
                <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {order.itens.map((item) => (
                    <div key={item.id} className="flex justify-between gap-2 py-2.5 text-sm">
                      <div>
                        <p className="font-semibold">
                          {item.quantidade}x {item.nomeSnapshot}
                        </p>
                        {item.opcionais.length > 0 && (
                          <p className="text-xs text-zinc-500">
                            {item.opcionais.map((o) => o.nome).join(', ')}
                          </p>
                        )}
                      </div>
                      <span className="font-semibold tabular-nums">
                        {formatBRL(item.precoUnitario * item.quantidade)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-1 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
                  <div className="flex justify-between text-zinc-500">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatBRL(order.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-500">
                    <span>Taxa de entrega</span>
                    <span className="tabular-nums">
                      {order.taxaEntrega === 0 ? 'Grátis' : formatBRL(order.taxaEntrega)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 text-base font-extrabold">
                    <span>Total</span>
                    <span className="tabular-nums text-[#EA1D2C]">{formatBRL(order.total)}</span>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="inline-flex items-center gap-1.5 font-display text-base font-bold text-zinc-900 dark:text-white">
                  <MapPin className="h-4 w-4 text-[#EA1D2C]" />
                  Entrega & Pagamento
                </h2>
                <div className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-300">
                  <p>
                    <strong className="text-zinc-900 dark:text-white">Cliente:</strong>{' '}
                    {order.clienteNome} · {order.clienteTelefone}
                  </p>
                  <p>
                    <strong className="text-zinc-900 dark:text-white">Endereço:</strong>{' '}
                    {order.enderecoJson.rua}, {order.enderecoJson.numero} —{' '}
                    {order.enderecoJson.bairro}, {order.enderecoJson.cidade}/
                    {order.enderecoJson.uf} (CEP {order.enderecoJson.cep})
                  </p>
                  {order.enderecoJson.complemento && (
                    <p>Complemento: {order.enderecoJson.complemento}</p>
                  )}
                  <p>
                    <strong className="text-zinc-900 dark:text-white">Pagamento:</strong>{' '}
                    {PAYMENT_LABELS[order.formaPagamento]}
                    {order.troco ? ` (Troco p/ ${formatBRL(order.troco)})` : ''}
                  </p>
                  {order.observacoes && <p>Obs: {order.observacoes}</p>}
                </div>

                {(() => {
                  const orderWaUrl = buildWhatsAppOrderUrl(
                    storeWhatsapp,
                    formatWhatsAppPlacedOrderMessage(order)
                  );
                  if (!orderWaUrl) return null;
                  return (
                    <a
                      href={orderWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#1ebe5d]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Enviar Pedido no WhatsApp da Loja
                    </a>
                  );
                })()}
              </section>
            </div>

            {/* Post-Delivery Review */}
            {order.status === 'entregue' && !order.reviewed && (
              <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                  Avalie seu pedido
                </h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Conte como foi sua experiência com {order.storeName}.
                </p>

                <div className="mt-4 flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNota(star)}
                      aria-label={`Dar nota ${star}`}
                      className="rounded-lg p-1"
                    >
                      <Star
                        className={`h-7 w-7 ${
                          star <= nota
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-zinc-300 dark:text-zinc-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  placeholder="Deixe um comentário opcional..."
                  className="mt-3 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                />

                <button
                  type="button"
                  disabled={reviewSending}
                  onClick={() => void handleReview()}
                  className="mt-3 rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#c81623]"
                >
                  Enviar Avaliação
                </button>
              </section>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
