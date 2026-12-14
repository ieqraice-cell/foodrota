import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  Banknote,
  CreditCard,
  Loader2,
  LogIn,
  MapPin,
  MessageCircle,
  QrCode,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { createOrderInDb, fetchStoreBySlugOrId } from '@/src/lib/firestoreDb';
import { resolveStoreDeliveryFee } from '@/src/lib/deliveryFee';
import { formatBRL } from '@/src/lib/format';
import { buildWhatsAppOrderUrl, formatWhatsAppCartMessage } from '@/src/lib/whatsapp';
import { useAuthStore } from '@/src/stores/authStore';
import { useCartStore } from '@/src/stores/cartStore';
import type { PaymentMethod, Store } from '@/src/types/domain';
import { Navbar } from '@/src/components/layout/Navbar';
import { Footer } from '@/src/components/layout/Footer';
import { useToast } from '@/src/components/ui/Toast';

const checkoutSchema = z.object({
  clienteNome: z.string().min(2, 'Informe seu nome completo'),
  clienteTelefone: z.string().min(8, 'Informe um telefone válido'),
  cep: z.string().min(8, 'Informe um CEP válido (8 dígitos)'),
  rua: z.string().min(2, 'Informe a rua ou avenida'),
  numero: z.string().min(1, 'Informe o número'),
  bairro: z.string().min(2, 'Informe o bairro'),
  cidade: z.string().min(2, 'Informe a cidade'),
  uf: z.string().min(2, 'UF').max(2, 'UF'),
  complemento: z.string().optional(),
  formaPagamento: z.enum(['pix', 'cartao', 'dinheiro']),
  troco: z.string().optional(),
  observacoes: z.string().optional(),
});

type CheckoutForm = z.infer<typeof checkoutSchema>;

interface ViaCepResponse {
  erro?: boolean;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);
  const addresses = useAuthStore((s) => s.addresses);
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const addGuestOrderId = useAuthStore((s) => s.addGuestOrderId);
  const { storeId, storeName, storeSlug, taxaEntrega, items, clearCart } = useCartStore();

  const [cepLoading, setCepLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [storeInfo, setStoreInfo] = useState<Store | null>(null);

  const defaultAddr = addresses.find((a) => a.padrao) || addresses[0];

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      clienteNome: user?.nome || '',
      clienteTelefone: user?.telefone || '',
      cep: defaultAddr?.cep || '',
      rua: defaultAddr?.rua || '',
      numero: defaultAddr?.numero || '',
      bairro: defaultAddr?.bairro || '',
      cidade: defaultAddr?.cidade || '',
      uf: defaultAddr?.uf || 'SP',
      complemento: defaultAddr?.complemento || '',
      formaPagamento: 'pix',
      troco: '',
      observacoes: '',
    },
  });

  useEffect(() => {
    if (user) {
      setValue('clienteNome', user.nome);
      if (user.telefone) setValue('clienteTelefone', user.telefone);
    }
  }, [user, setValue]);

  useEffect(() => {
    if (defaultAddr) {
      setValue('cep', defaultAddr.cep);
      setValue('rua', defaultAddr.rua);
      setValue('numero', defaultAddr.numero);
      setValue('bairro', defaultAddr.bairro);
      setValue('cidade', defaultAddr.cidade);
      setValue('uf', defaultAddr.uf);
      setValue('complemento', defaultAddr.complemento || '');
    }
  }, [defaultAddr, setValue]);

  useEffect(() => {
    const targetSlug = storeSlug || storeId;
    if (!targetSlug) return;
    fetchStoreBySlugOrId(targetSlug)
      .then((res) => {
        if (res?.store) setStoreInfo(res.store);
      })
      .catch(() => {});
  }, [storeSlug, storeId]);

  const allValues = watch();
  const paymentMethod = allValues.formaPagamento;
  const cepValue = allValues.cep;
  const bairroValue = allValues.bairro;

  const feeInfo = storeInfo
    ? resolveStoreDeliveryFee(storeInfo, bairroValue)
    : { fee: taxaEntrega, matchedNeighborhood: null };
  const effectiveDeliveryFee = feeInfo.fee;

  const subtotal = items.reduce((acc, it) => acc + it.baseUnitPrice * it.quantidade, 0);
  const total = subtotal + effectiveDeliveryFee;

  const whatsappCheckoutUrl =
    items.length > 0 && storeInfo?.whatsapp
      ? buildWhatsAppOrderUrl(
          storeInfo.whatsapp,
          formatWhatsAppCartMessage({
            storeName: storeInfo.nome || storeName,
            items,
            subtotal,
            taxaEntrega: effectiveDeliveryFee,
            matchedNeighborhood: feeInfo.matchedNeighborhood?.bairro || null,
            total,
            clienteNome: allValues.clienteNome,
            clienteTelefone: allValues.clienteTelefone,
            cep: allValues.cep,
            rua: allValues.rua,
            numero: allValues.numero,
            bairro: allValues.bairro,
            cidade: allValues.cidade,
            uf: allValues.uf,
            complemento: allValues.complemento,
            formaPagamento: allValues.formaPagamento,
            troco: allValues.troco,
            observacoes: allValues.observacoes,
          })
        )
      : null;

  const lookupCep = async () => {
    const cleanCep = (cepValue || '').replace(/\D/g, '');
    if (cleanCep.length !== 8) {
      showToast('Digite um CEP com 8 dígitos para buscar.', 'error');
      return;
    }
    setCepLoading(true);
    try {
      const resp = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
      const data = (await resp.json()) as ViaCepResponse;
      if (data.erro) {
        showToast('CEP não encontrado na base dos Correios.', 'error');
        return;
      }
      if (data.logradouro) setValue('rua', data.logradouro, { shouldValidate: true });
      if (data.bairro) setValue('bairro', data.bairro, { shouldValidate: true });
      if (data.localidade) setValue('cidade', data.localidade, { shouldValidate: true });
      if (data.uf) setValue('uf', data.uf, { shouldValidate: true });
      showToast('Endereço preenchido automaticamente via CEP.', 'success');
    } catch {
      showToast('Não foi possível consultar o ViaCEP agora. Preencha manualmente.', 'info');
    } finally {
      setCepLoading(false);
    }
  };

  const applySavedAddress = (addrId: string) => {
    const found = addresses.find((a) => a.id === addrId);
    if (!found) return;
    setValue('cep', found.cep);
    setValue('rua', found.rua);
    setValue('numero', found.numero);
    setValue('bairro', found.bairro);
    setValue('cidade', found.cidade);
    setValue('uf', found.uf);
    setValue('complemento', found.complemento || '');
  };

  const handleCheckoutGoogleLogin = async () => {
    setSigningIn(true);
    try {
      await loginWithGoogle();
      showToast('Conta Google conectada! Agora confirme seu pedido.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao entrar com Google.', 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const onSubmit = async (values: CheckoutForm) => {
    if (!storeId || items.length === 0) {
      showToast('Sua sacola está vazia.', 'error');
      return;
    }

    let activeUser = user;
    if (!activeUser) {
      try {
        activeUser = await loginWithGoogle();
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Entre com sua conta Google para enviar o pedido.',
          'error'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const targetStore =
        storeInfo || (await fetchStoreBySlugOrId(storeSlug || storeId))?.store || null;
      if (!targetStore) {
        showToast('Loja não encontrada para finalizar o pedido.', 'error');
        return;
      }

      const parsedTroco =
        values.formaPagamento === 'dinheiro' && values.troco
          ? Number(values.troco.replace(',', '.'))
          : null;

      const createdOrder = await createOrderInDb(activeUser, targetStore, {
        clienteNome: values.clienteNome,
        clienteTelefone: values.clienteTelefone,
        endereco: {
          cep: values.cep,
          rua: values.rua,
          numero: values.numero,
          bairro: values.bairro,
          cidade: values.cidade,
          uf: values.uf,
          complemento: values.complemento,
        },
        formaPagamento: values.formaPagamento as PaymentMethod,
        troco: Number.isFinite(parsedTroco) ? parsedTroco : null,
        observacoes: values.observacoes,
        itens: items.map((it) => ({
          productId: it.productId,
          quantidade: it.quantidade,
          optionIds: it.opcionais.map((o) => o.itemId),
          observacao: it.observacao,
        })),
      });

      addGuestOrderId(createdOrder.id);
      clearCart();
      showToast(`Pedido ${createdOrder.codigo} enviado com sucesso!`, 'success');
      navigate(`/pedidos/${createdOrder.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao enviar pedido.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <Link
          to={storeSlug ? `/cardapio/${storeSlug}` : '/'}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-600 hover:text-[#EA1D2C] dark:text-zinc-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para {storeName || 'o cardápio'}
        </Link>

        <h1 className="mt-4 font-display text-2xl font-extrabold text-zinc-900 dark:text-white sm:text-3xl">
          Finalizar Pedido
        </h1>

        {items.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <ShoppingBag className="mx-auto h-10 w-10 text-zinc-400" />
            <p className="mt-3 font-display text-lg font-bold">Sua sacola está vazia</p>
            <Link
              to="/"
              className="mt-4 inline-block rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white"
            >
              Ver Cardápio
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {/* Customer Data */}
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                  1. Seus Dados
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Nome completo
                    </label>
                    <input
                      {...register('clienteNome')}
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                      placeholder="Ex.: Ana Paula Silva"
                    />
                    {errors.clienteNome && (
                      <p className="mt-1 text-xs text-[#EA1D2C]">{errors.clienteNome.message}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Telefone / WhatsApp
                    </label>
                    <input
                      {...register('clienteTelefone')}
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                      placeholder="(11) 99999-9999"
                    />
                    {errors.clienteTelefone && (
                      <p className="mt-1 text-xs text-[#EA1D2C]">{errors.clienteTelefone.message}</p>
                    )}
                  </div>
                </div>
              </section>

              {/* Delivery Address + ViaCEP */}
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
                    <MapPin className="h-5 w-5 text-[#EA1D2C]" />
                    2. Endereço de Entrega
                  </h2>
                  {addresses.length > 0 && (
                    <select
                      aria-label="Selecionar endereço salvo"
                      onChange={(e) => applySavedAddress(e.target.value)}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
                    >
                      <option value="">Usar endereço salvo...</option>
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.apelido} — {a.rua}, {a.numero}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      CEP (ViaCEP)
                    </label>
                    <div className="mt-1 flex gap-2">
                      <input
                        {...register('cep')}
                        placeholder="01310-100"
                        className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm tabular-nums focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                      />
                      <button
                        type="button"
                        onClick={() => void lookupCep()}
                        disabled={cepLoading}
                        className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                      >
                        {cepLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                        Buscar
                      </button>
                    </div>
                    {errors.cep && <p className="mt-1 text-xs text-[#EA1D2C]">{errors.cep.message}</p>}
                  </div>

                  <div className="sm:col-span-7">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Rua / Avenida
                    </label>
                    <input
                      {...register('rua')}
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                    />
                    {errors.rua && <p className="mt-1 text-xs text-[#EA1D2C]">{errors.rua.message}</p>}
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Número
                    </label>
                    <input
                      {...register('numero')}
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                    />
                    {errors.numero && (
                      <p className="mt-1 text-xs text-[#EA1D2C]">{errors.numero.message}</p>
                    )}
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Bairro
                    </label>
                    <input
                      {...register('bairro')}
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                    />
                    {errors.bairro && (
                      <p className="mt-1 text-xs text-[#EA1D2C]">{errors.bairro.message}</p>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Cidade
                    </label>
                    <input
                      {...register('cidade')}
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                    />
                    {errors.cidade && (
                      <p className="mt-1 text-xs text-[#EA1D2C]">{errors.cidade.message}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      UF
                    </label>
                    <input
                      {...register('uf')}
                      maxLength={2}
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm uppercase focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>

                  <div className="sm:col-span-12">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Complemento / Ponto de referência
                    </label>
                    <input
                      {...register('complemento')}
                      placeholder="Apto 42, Bloco B..."
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>
                </div>
              </section>

              {/* Payment Method */}
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                  3. Forma de Pagamento
                </h2>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3.5 text-sm font-semibold transition-colors ${
                      paymentMethod === 'pix'
                        ? 'border-[#EA1D2C] bg-[#EA1D2C]/8 text-[#EA1D2C]'
                        : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    <input type="radio" value="pix" {...register('formaPagamento')} className="sr-only" />
                    <QrCode className="h-4 w-4 shrink-0" />
                    PIX
                  </label>

                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3.5 text-sm font-semibold transition-colors ${
                      paymentMethod === 'cartao'
                        ? 'border-[#EA1D2C] bg-[#EA1D2C]/8 text-[#EA1D2C]'
                        : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    <input type="radio" value="cartao" {...register('formaPagamento')} className="sr-only" />
                    <CreditCard className="h-4 w-4 shrink-0" />
                    Cartão
                  </label>

                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3.5 text-sm font-semibold transition-colors ${
                      paymentMethod === 'dinheiro'
                        ? 'border-[#EA1D2C] bg-[#EA1D2C]/8 text-[#EA1D2C]'
                        : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    <input type="radio" value="dinheiro" {...register('formaPagamento')} className="sr-only" />
                    <Banknote className="h-4 w-4 shrink-0" />
                    Dinheiro
                  </label>
                </div>

                {paymentMethod === 'dinheiro' && (
                  <div className="mt-4">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Precisa de troco para quanto? (deixe vazio se não precisar)
                    </label>
                    <input
                      {...register('troco')}
                      placeholder="Ex.: 100"
                      className="mt-1 h-10 w-full max-w-xs rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm tabular-nums focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>
                )}

                <div className="mt-4">
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    Observações para a loja
                  </label>
                  <textarea
                    {...register('observacoes')}
                    rows={2}
                    placeholder="Ex.: interfone não funciona, ligar ao chegar..."
                    className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </section>
            </div>

            {/* Order Summary */}
            <aside className="lg:col-span-5">
              <div className="sticky top-20 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                  Resumo — {storeName}
                </h2>

                <div className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {items.map((item) => (
                    <div key={item.cartItemId} className="flex justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.quantidade}x {item.nome}
                        </p>
                        {item.opcionais.length > 0 && (
                          <p className="text-xs text-zinc-500">
                            {item.opcionais.map((o) => o.nome).join(', ')}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {formatBRL(item.baseUnitPrice * item.quantidade)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 space-y-2 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatBRL(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                    <span>
                      Taxa de entrega
                      {feeInfo.matchedNeighborhood
                        ? ` (${feeInfo.matchedNeighborhood.bairro})`
                        : storeInfo?.taxasPorBairro && storeInfo.taxasPorBairro.length > 0
                        ? ' (padrão)'
                        : ''}
                    </span>
                    <span className="tabular-nums font-medium">
                      {effectiveDeliveryFee === 0 ? 'Grátis' : formatBRL(effectiveDeliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-zinc-200 pt-3 text-base font-extrabold text-zinc-900 dark:border-zinc-800 dark:text-white">
                    <span>Total</span>
                    <span className="tabular-nums text-[#EA1D2C]">{formatBRL(total)}</span>
                  </div>
                </div>

                {!user ? (
                  <div className="mt-5 space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/70">
                    <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      Conecte sua conta Google para enviar o pedido e acompanhar em tempo real.
                    </p>
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => void handleCheckoutGoogleLogin()}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-3 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900"
                    >
                      {signingIn ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <LogIn className="h-4 w-4" />
                      )}
                      Entrar com Google para enviar pedido
                    </button>
                  </div>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#EA1D2C] px-5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#c81623] disabled:bg-zinc-400"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Confirmar Pedido · {formatBRL(total)}
                  </button>
                )}

                {whatsappCheckoutUrl && (
                  <a
                    href={whatsappCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#1ebe5d]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar Pedido pelo WhatsApp · {formatBRL(total)}
                  </a>
                )}
              </div>
            </aside>
          </form>
        )}
      </main>

      <Footer />
    </div>
  );
}
