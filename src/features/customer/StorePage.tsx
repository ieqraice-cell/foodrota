import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  LayoutDashboard,
  MapPin,
  Moon,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import {
  fetchStoreBySlugOrId,
  subscribeStoreById,
  type StoreDetailData,
} from '@/src/lib/firestoreDb';
import { formatBRL, formatDateTime, PRODUCT_TAG_META } from '@/src/lib/format';
import { useAuthStore } from '@/src/stores/authStore';
import { useCartStore } from '@/src/stores/cartStore';
import { useThemeStore } from '@/src/stores/themeStore';
import type { Product } from '@/src/types/domain';
import { Navbar } from '@/src/components/layout/Navbar';
import { Footer } from '@/src/components/layout/Footer';
import { ResilientImage } from '@/src/components/ui/ResilientImage';
import { useToast } from '@/src/components/ui/Toast';
import { ProductOptionsModal } from './ProductOptionsModal';

export function StorePage({
  menuOnly = false,
  forcedSlug,
}: {
  menuOnly?: boolean;
  forcedSlug?: string;
}) {
  const { slug } = useParams<{ slug: string }>();
  const targetSlug = forcedSlug || slug;
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);
  const emailVerified = useAuthStore((s) => s.emailVerified);
  const addItem = useCartStore((s) => s.addItem);
  const cartItems = useCartStore((s) => s.items);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const dark = useThemeStore((s) => s.dark);
  const toggleTheme = useThemeStore((s) => s.toggle);
  const totalCartCount = cartItems.reduce((acc, it) => acc + it.quantidade, 0);
  const canAccessAdmin = Boolean(
    user && emailVerified && (user.role === 'admin' || user.role === 'lojista')
  );

  const [data, setData] = useState<StoreDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchMenu, setSearchMenu] = useState('');
  const [modalProduct, setModalProduct] = useState<Product | null>(null);

  const fetchStore = useCallback(async () => {
    if (!targetSlug) return;
    try {
      const res = await fetchStoreBySlugOrId(targetSlug);
      if (!res) {
        setError('Loja não encontrada.');
        setData(null);
      } else {
        setData(res);
        setError('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar loja.');
    } finally {
      setLoading(false);
    }
  }, [targetSlug]);

  useEffect(() => {
    setLoading(true);
    void fetchStore();
  }, [fetchStore]);

  const storeId = data?.store.id;
  useEffect(() => {
    if (!storeId) return;
    return subscribeStoreById(storeId, () => {
      void fetchStore();
    });
  }, [storeId, fetchStore]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!data) return counts;
    for (const p of data.products) {
      counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1);
    }
    return counts;
  }, [data]);

  const visibleStoreCategories = useMemo(() => {
    if (!data) return [];
    return data.storeCategories.filter((sc) => (categoryCounts.get(sc.id) || 0) > 0);
  }, [data, categoryCounts]);

  const groupedSections = useMemo(() => {
    if (!data) return [];
    const q = searchMenu.trim().toLowerCase();
    const filteredProducts = data.products.filter((p) => {
      if (activeCategoryId !== 'all' && p.categoryId !== activeCategoryId) return false;
      if (q && !`${p.nome} ${p.descricao}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const sections: Array<{ id: string; nome: string; items: Product[] }> = [];
    for (const sc of data.storeCategories) {
      const items = filteredProducts.filter((p) => p.categoryId === sc.id);
      if (items.length > 0) {
        sections.push({ id: sc.id, nome: sc.nome, items });
      }
    }

    const uncategorized = filteredProducts.filter(
      (p) => !data.storeCategories.some((sc) => sc.id === p.categoryId)
    );
    if (uncategorized.length > 0) {
      sections.push({ id: 'outros', nome: 'Outros Itens', items: uncategorized });
    }
    return sections;
  }, [data, activeCategoryId, searchMenu]);

  const handleQuickOrModal = (product: Product) => {
    if (!data) return;
    setModalProduct(product);
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10]">
      {menuOnly ? (
        <header className="no-print sticky top-0 z-40 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {data?.store ? (
                <ResilientImage
                  src={data.store.logoUrl}
                  alt={data.store.nome}
                  className="h-9 w-9 shrink-0 rounded-xl border border-zinc-200 object-cover dark:border-zinc-700"
                />
              ) : (
                <div className="h-9 w-9 shrink-0 rounded-xl bg-[#EA1D2C]/15" />
              )}
              <div className="min-w-0">
                <p className="truncate font-display text-base font-extrabold text-zinc-900 dark:text-white">
                  {data?.store?.nome || 'Cardápio Digital'}
                </p>
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Cardápio Online
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {canAccessAdmin && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-zinc-800 sm:text-sm dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 whitespace-nowrap shrink-0"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  <span>{user?.role === 'admin' ? 'Painel Admin' : 'Painel'}</span>
                </Link>
              )}

              {user?.role !== 'admin' && (
                <Link
                  to="/pedidos"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                >
                  <Package className="h-4 w-4" />
                  <span className="hidden sm:inline">Meus Pedidos</span>
                </Link>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 shrink-0"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {user ? (
                <Link
                  to="/perfil"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-300 sm:text-sm dark:border-zinc-700 dark:text-zinc-200 whitespace-nowrap shrink-0"
                >
                  <UserIcon className="h-4 w-4 text-[#EA1D2C]" />
                  <span className="hidden max-w-[100px] truncate sm:inline">
                    {user.nome.split(' ')[0]}
                  </span>
                </Link>
              ) : (
                <Link
                  to="/entrar"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-[#EA1D2C] hover:text-[#EA1D2C] sm:text-sm dark:border-zinc-700 dark:text-zinc-100 whitespace-nowrap shrink-0"
                >
                  <UserIcon className="h-4 w-4" />
                  <span>Entrar</span>
                </Link>
              )}

              {user?.role !== 'admin' && (
                <button
                  type="button"
                  onClick={openDrawer}
                  aria-label="Abrir sacola de compras"
                  className="relative inline-flex items-center gap-2 rounded-xl bg-[#EA1D2C] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#c81623] whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span className="hidden sm:inline">Sacola</span>
                  {totalCartCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold tabular-nums text-[#EA1D2C]">
                      {totalCartCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </header>
      ) : (
        <Navbar />
      )}

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {!menuOnly && (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-600 hover:text-[#EA1D2C] dark:text-zinc-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para todas as lojas
          </Link>
        )}

        {loading ? (
          <div className="mt-5 space-y-4">
            <div className="h-56 animate-pulse rounded-2xl bg-white dark:bg-zinc-900" />
            <div className="h-40 animate-pulse rounded-2xl bg-white dark:bg-zinc-900" />
          </div>
        ) : error || !data ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="font-display text-lg font-bold">{error || 'Loja não encontrada'}</p>
            <Link
              to="/"
              className="mt-4 inline-block rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white"
            >
              Ir para o Cardápio
            </Link>
          </div>
        ) : (
          <>
            {/* Store Header Banner */}
            <section className="mt-4 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="relative h-48 sm:h-60">
                <ResilientImage
                  src={data.store.bannerUrl}
                  alt={data.store.nome}
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              </div>

              <div className="relative px-5 pb-6 pt-4 sm:px-8">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex items-end gap-4">
                    <ResilientImage
                      src={data.store.logoUrl}
                      alt={data.store.nome}
                      className="-mt-14 h-20 w-20 shrink-0 rounded-2xl border-4 border-white bg-white object-cover shadow-md dark:border-zinc-900 sm:h-24 sm:w-24"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white sm:text-3xl">
                          {data.store.nome}
                        </h1>
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase ${
                            data.store.aberto && data.store.status === 'aberta'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-red-50 text-[#EA1D2C] dark:bg-red-950/60'
                          }`}
                        >
                          {data.store.aberto && data.store.status === 'aberta'
                            ? 'Aberta'
                            : data.store.status === 'pausada'
                            ? 'Pausada'
                            : 'Fechada'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                        {data.store.descricao}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Star className="h-4 w-4 fill-current" />
                      {data.store.avaliacao.toFixed(1)} ({data.store.totalAvaliacoes})
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-4 w-4 text-zinc-400" />
                      {data.store.tempoMedio} min
                    </span>
                    <span className="tabular-nums">
                      {data.store.taxaEntrega === 0
                        ? 'Entrega Grátis'
                        : `Entrega ${formatBRL(data.store.taxaEntrega)}`}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {data.store.endereco}
                  </span>
                  <span>
                    Horário: {data.store.horarioJson.abertura} às {data.store.horarioJson.fechamento}
                  </span>
                  {data.category && <span>Categoria: {data.category.nome}</span>}
                </div>

                {data.store.taxasPorBairro && data.store.taxasPorBairro.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                    <span className="font-bold text-zinc-800 dark:text-zinc-100">
                      Taxas por bairro:
                    </span>
                    {data.store.taxasPorBairro.map((rule, idx) => (
                      <span key={`${rule.bairro}-${idx}`} className="tabular-nums">
                        {rule.bairro} ({rule.taxa === 0 ? 'Grátis' : formatBRL(rule.taxa)})
                        {idx < data.store.taxasPorBairro!.length - 1 ? ' ·' : ''}
                      </span>
                    ))}
                    <span className="text-zinc-400">
                      · Demais bairros: {data.store.taxaEntrega === 0 ? 'Grátis' : formatBRL(data.store.taxaEntrega)}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Menu Layout: Sticky Categories Sidebar + Products */}
            <div className="mt-8 grid gap-6 lg:grid-cols-12">
              <aside className="lg:col-span-3">
                <div className="sticky top-20 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="search"
                      value={searchMenu}
                      onChange={(e) => setSearchMenu(e.target.value)}
                      placeholder="Buscar no cardápio..."
                      className="h-9 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-9 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                  </div>

                  <h2 className="mt-5 px-1 text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Categorias da Loja
                  </h2>
                  <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
                    <button
                      type="button"
                      onClick={() => setActiveCategoryId('all')}
                      className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors ${
                        activeCategoryId === 'all'
                          ? 'bg-[#EA1D2C] text-white'
                          : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="truncate">Todo o cardápio</span>
                      <span
                        className={`text-xs tabular-nums ${
                          activeCategoryId === 'all' ? 'text-white/85' : 'text-zinc-400'
                        }`}
                      >
                        {data.products.length}
                      </span>
                    </button>
                    {visibleStoreCategories.map((sc) => {
                      const count = categoryCounts.get(sc.id) || 0;
                      const isActive = activeCategoryId === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setActiveCategoryId(sc.id)}
                          className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors ${
                            isActive
                              ? 'bg-[#EA1D2C] text-white'
                              : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <span className="truncate">{sc.nome}</span>
                          <span
                            className={`text-xs tabular-nums ${
                              isActive ? 'text-white/85' : 'text-zinc-400'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </aside>

              <div className="space-y-8 lg:col-span-9">
                {groupedSections.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
                    <p className="text-sm font-medium text-zinc-500">
                      Nenhum item encontrado neste cardápio.
                    </p>
                  </div>
                ) : (
                  groupedSections.map((section) => (
                    <section key={section.id}>
                      <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-white">
                        {section.nome}
                      </h2>
                      <div className="mt-3.5 grid gap-4 sm:grid-cols-2">
                        {section.items.map((product) => {
                          const hasPromo =
                            typeof product.precoPromo === 'number' &&
                            product.precoPromo >= 0 &&
                            product.precoPromo < product.preco;
                          const effectivePrice = hasPromo ? product.precoPromo! : product.preco;
                          const storeClosed = !data.store.aberto || data.store.status !== 'aberta';

                          return (
                            <article
                              key={product.id}
                              onClick={() => {
                                if (user?.role !== 'admin') handleQuickOrModal(product);
                              }}
                              className={`flex gap-3.5 rounded-2xl border border-zinc-200 bg-white p-3.5 transition-all hover:border-zinc-300 hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 ${
                                user?.role !== 'admin' ? 'cursor-pointer' : ''
                              } ${!product.disponivel ? 'opacity-60' : ''}`}
                            >
                              <div className="flex min-w-0 flex-1 flex-col justify-between">
                                <div>
                                  <h3 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                                    {product.nome}
                                  </h3>
                                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                                    {product.descricao}
                                  </p>
                                  {product.tags.length > 0 && (
                                    <p className="mt-1.5 text-[11px] font-semibold">
                                      {product.tags.map((tag, idx) => (
                                        <span
                                          key={tag}
                                          className={PRODUCT_TAG_META[tag]?.colorClass || ''}
                                        >
                                          {idx > 0 ? ' · ' : ''}
                                          {PRODUCT_TAG_META[tag]?.label || tag}
                                        </span>
                                      ))}
                                    </p>
                                  )}
                                </div>

                                <div className="mt-3 flex items-center justify-between gap-2">
                                  <div>
                                    <span className="text-sm font-extrabold tabular-nums text-zinc-900 dark:text-white">
                                      {formatBRL(effectivePrice)}
                                    </span>
                                    {hasPromo && (
                                      <span className="ml-2 text-xs tabular-nums text-zinc-400 line-through">
                                        {formatBRL(product.preco)}
                                      </span>
                                    )}
                                  </div>

                                  {user?.role !== 'admin' && (
                                    <button
                                      type="button"
                                      disabled={!product.disponivel || storeClosed}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleQuickOrModal(product);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-xl bg-[#EA1D2C] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#c81623] disabled:cursor-not-allowed disabled:bg-zinc-400"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                      {!product.disponivel ? 'Esgotado' : 'Adicionar'}
                                    </button>
                                  )}
                                </div>
                              </div>

                              <ResilientImage
                                src={product.fotoUrl}
                                alt={product.nome}
                                className="h-28 w-28 shrink-0 rounded-xl object-cover"
                              />
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  ))
                )}

                {/* Customer Reviews */}
                {data.reviews.length > 0 && (
                  <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                    <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                      Avaliações recentes
                    </h2>
                    <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                      {data.reviews.slice(0, 6).map((rev) => (
                        <div key={rev.id} className="py-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {rev.clienteNome}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                              <Star className="h-3.5 w-3.5 fill-current" />
                              {rev.nota.toFixed(1)}
                            </span>
                          </div>
                          {rev.comentario && (
                            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                              {rev.comentario}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-zinc-400">
                            {formatDateTime(rev.createdAt)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      <ProductOptionsModal
        product={modalProduct}
        storeClosed={!data?.store.aberto || data?.store.status !== 'aberta'}
        onClose={() => setModalProduct(null)}
        onConfirm={(product, quantidade, opcionais, observacao) => {
          if (!data) return;
          const result = addItem(data.store, product, quantidade, opcionais, observacao);
          setModalProduct(null);
          if (result === 'added') {
            showToast(`${product.nome} adicionado à sacola.`, 'success');
          }
        }}
      />

      {menuOnly ? (
        <footer className="mt-14 border-t border-zinc-200 bg-white py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4">
            <span>
              {data?.store ? `${data.store.nome} · ${data.store.endereco}` : 'Cardápio Digital'}
            </span>
            <Link
              to={canAccessAdmin ? '/admin' : '/entrar'}
              className="font-semibold text-zinc-700 hover:text-[#EA1D2C] dark:text-zinc-300"
            >
              {canAccessAdmin ? 'Voltar ao Painel Admin' : 'Área do Lojista'}
            </Link>
          </div>
        </footer>
      ) : (
        <Footer />
      )}
    </div>
  );
}
