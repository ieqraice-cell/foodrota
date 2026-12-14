import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Search,
  Star,
  Store as StoreIcon,
} from 'lucide-react';
import { subscribePublicCatalog, type CatalogSnapshotData } from '@/src/lib/firestoreDb';
import { formatBRL, sanitizeHref } from '@/src/lib/format';
import type { Category } from '@/src/types/domain';
import { Navbar } from '@/src/components/layout/Navbar';
import { Footer } from '@/src/components/layout/Footer';
import { CategoryIcon } from '@/src/components/ui/CategoryIcon';
import { ResilientImage } from '@/src/components/ui/ResilientImage';
import { useAuthStore } from '@/src/stores/authStore';
import { StorePage } from './StorePage';

export function HomePage() {
  const user = useAuthStore((s) => s.user);
  const emailVerified = useAuthStore((s) => s.emailVerified);
  const canAccessAdmin = Boolean(
    user && emailVerified && (user.role === 'admin' || user.role === 'lojista')
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(searchParams.get('busca') || '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [freeDelivery, setFreeDelivery] = useState(false);
  const [fastDelivery, setFastDelivery] = useState(false);
  const [topRated, setTopRated] = useState(false);
  const [maxFee, setMaxFee] = useState<'all' | '5' | '10'>('all');
  const [sortBy, setSortBy] = useState<'relevancia' | 'avaliacao' | 'tempo' | 'taxa'>('relevancia');

  const [catalog, setCatalog] = useState<CatalogSnapshotData | null>(null);
  const [loading, setLoading] = useState(true);
  const [bannerIndex, setBannerIndex] = useState(0);

  useEffect(() => {
    const unsubscribe = subscribePublicCatalog((data) => {
      setCatalog(data);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const banners = catalog?.banners || [];
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % banners.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [catalog?.banners]);

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    if (q.trim()) {
      setSearchParams({ busca: q.trim() }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    catalog?.categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [catalog?.categories]);

  const visibleCategories = useMemo(() => {
    const stores = catalog?.stores || [];
    const cats = catalog?.categories || [];
    if (stores.length === 0) return [];
    const activeCatIds = new Set<string>();
    stores.forEach((store) => {
      if (store.categoriaId) activeCatIds.add(store.categoriaId);
      store.categoriasIds?.forEach((id) => activeCatIds.add(id));
    });
    return cats.filter((cat) => activeCatIds.has(cat.id));
  }, [catalog?.categories, catalog?.stores]);

  useEffect(() => {
    if (
      selectedCategoryId !== 'all' &&
      !visibleCategories.some((c) => c.id === selectedCategoryId)
    ) {
      setSelectedCategoryId('all');
    }
  }, [selectedCategoryId, visibleCategories]);

  const filteredStores = useMemo(() => {
    const stores = catalog?.stores || [];
    const q = searchQuery.trim().toLowerCase();

    const list = stores.filter((store) => {
      if (
        selectedCategoryId !== 'all' &&
        store.categoriaId !== selectedCategoryId &&
        !store.categoriasIds?.includes(selectedCategoryId)
      ) {
        return false;
      }
      if (onlyOpen && (!store.aberto || store.status !== 'aberta')) return false;
      if (freeDelivery && store.taxaEntrega > 0) return false;
      if (fastDelivery && store.tempoMedio > 30) return false;
      if (topRated && store.avaliacao < 4.8) return false;
      if (maxFee === '5' && store.taxaEntrega > 5) return false;
      if (maxFee === '10' && store.taxaEntrega > 10) return false;
      if (q) {
        const catName = categoryMap.get(store.categoriaId)?.nome.toLowerCase() || '';
        const haystack = `${store.nome} ${store.descricao} ${catName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'avaliacao') {
      return [...list].sort((a, b) => b.avaliacao - a.avaliacao);
    }
    if (sortBy === 'tempo') {
      return [...list].sort((a, b) => a.tempoMedio - b.tempoMedio);
    }
    if (sortBy === 'taxa') {
      return [...list].sort((a, b) => a.taxaEntrega - b.taxaEntrega);
    }
    return list;
  }, [
    catalog?.stores,
    selectedCategoryId,
    onlyOpen,
    freeDelivery,
    fastDelivery,
    topRated,
    maxFee,
    sortBy,
    searchQuery,
    categoryMap,
  ]);

  const banners = catalog?.banners || [];
  const activeBanner = banners[bannerIndex % Math.max(1, banners.length)];

  if (!loading && catalog?.stores.length === 1) {
    if (user?.role === 'admin' && emailVerified) {
      return <Navigate to="/admin" replace />;
    }
    return <StorePage forcedSlug={catalog.stores[0].slug} menuOnly />;
  }

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10]">
      <Navbar searchQuery={searchQuery} onSearchChange={handleSearchChange} />

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {/* Mobile search input */}
        <div className="mb-5 md:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Buscar lojas, pratos, mercado..."
              aria-label="Buscar lojas"
              className="h-11 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>
        </div>

        {/* Rotating Promotional Banner */}
        {activeBanner && (
          <section className="relative overflow-hidden rounded-2xl border border-zinc-200/70 bg-zinc-900 text-white shadow-sm dark:border-zinc-800">
            <div className="grid min-h-[220px] items-center md:grid-cols-12">
              <div className="relative z-10 p-6 sm:p-8 md:col-span-7">
                <span className="inline-block rounded-md bg-[#EA1D2C] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white">
                  {activeBanner.badge}
                </span>
                <h1 className="mt-3 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
                  {activeBanner.titulo}
                </h1>
                <p className="mt-2 max-w-lg text-sm text-zinc-300">
                  {activeBanner.subtitulo}
                </p>
                <div className="mt-5 flex items-center gap-3">
                  <Link
                    to={sanitizeHref(activeBanner.ctaLink)}
                    className="inline-flex items-center rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-zinc-900 transition-colors hover:bg-zinc-100"
                  >
                    {activeBanner.ctaTexto}
                  </Link>
                  {banners.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setBannerIndex((prev) => (prev - 1 + banners.length) % banners.length)
                        }
                        aria-label="Banner anterior"
                        className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setBannerIndex((prev) => (prev + 1) % banners.length)}
                        aria-label="Próximo banner"
                        className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="relative h-48 md:col-span-5 md:h-full md:min-h-[240px]">
                <ResilientImage
                  src={activeBanner.imagemUrl}
                  alt={activeBanner.titulo}
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-900 via-transparent md:bg-gradient-to-r md:from-zinc-900 md:to-transparent" />
              </div>
            </div>
          </section>
        )}

        {/* Categories Grid */}
        {visibleCategories.length > 0 && (
          <section className="mt-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                Categorias
              </h2>
              {selectedCategoryId !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  className="text-xs font-semibold text-[#EA1D2C] hover:underline"
                >
                  Ver todas
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`flex min-w-[108px] shrink-0 flex-col items-center gap-2 rounded-2xl border px-4 py-3 text-center transition-colors ${
                  selectedCategoryId === 'all'
                    ? 'border-[#EA1D2C] bg-[#EA1D2C]/8 text-[#EA1D2C]'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                  <StoreIcon className="h-5 w-5" />
                </div>
                <span className="line-clamp-1 text-xs font-semibold">Todas</span>
              </button>

              {visibleCategories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(active ? 'all' : cat.id)}
                    className={`flex min-w-[108px] shrink-0 flex-col items-center gap-2 rounded-2xl border px-4 py-3 text-center transition-colors ${
                      active
                        ? 'border-[#EA1D2C] bg-[#EA1D2C]/8 text-[#EA1D2C]'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                      <CategoryIcon name={cat.icone} className="h-5 w-5" />
                    </div>
                    <span className="line-clamp-1 text-xs font-semibold">
                      {cat.nome.split('/')[0].trim()}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Filters Toolbar */}
        {(catalog?.stores || []).length > 1 && (
          <section className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                <Filter className="h-3.5 w-3.5" />
                Filtros
              </span>

              <button
                type="button"
                onClick={() => setOnlyOpen((v) => !v)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  onlyOpen
                    ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                Abertas agora
              </button>

              <button
                type="button"
                onClick={() => setFreeDelivery((v) => !v)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  freeDelivery
                    ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                Frete grátis
              </button>

              <button
                type="button"
                onClick={() => setFastDelivery((v) => !v)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  fastDelivery
                    ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                Até 30 min
              </button>

              <button
                type="button"
                onClick={() => setTopRated((v) => !v)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  topRated
                    ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                Nota 4.8+
              </button>

              <select
                aria-label="Filtrar por taxa de entrega"
                value={maxFee}
                onChange={(e) => setMaxFee(e.target.value as 'all' | '5' | '10')}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <option value="all">Qualquer taxa</option>
                <option value="5">Taxa até R$ 5</option>
                <option value="10">Taxa até R$ 10</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-stores" className="text-xs font-medium text-zinc-500">
                Ordenar:
              </label>
              <select
                id="sort-stores"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'relevancia' | 'avaliacao' | 'tempo' | 'taxa')
                }
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <option value="relevancia">Destaques</option>
                <option value="avaliacao">Melhor avaliação</option>
                <option value="tempo">Menor tempo</option>
                <option value="taxa">Menor taxa</option>
              </select>
            </div>
          </section>
        )}

        {/* Store Listing */}
        <section className="mt-7">
          {(catalog?.stores || []).length > 0 && (
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-white">
                {(catalog?.stores || []).length === 1 ? 'Nossa Loja Delivery' : 'Lojas disponíveis'}
              </h2>
              <span className="text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
                {filteredStores.length} {filteredStores.length === 1 ? 'loja' : 'lojas'}
              </span>
            </div>
          )}

          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-64 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                />
              ))}
            </div>
          ) : (catalog?.stores || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-700 dark:bg-zinc-900">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EA1D2C]/10 text-[#EA1D2C]">
                <StoreIcon className="h-7 w-7" />
              </div>
              <h2 className="mt-4 font-display text-xl font-extrabold text-zinc-900 dark:text-white">
                Cardápio em preparação
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
                Em breve nosso cardápio estará disponível por aqui para você fazer seus pedidos online.
              </p>
              {canAccessAdmin && (
                <Link
                  to="/admin/lojas"
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#c81623]"
                >
                  <StoreIcon className="h-4 w-4" />
                  Abrir Painel e Cadastrar Loja
                </Link>
              )}
            </div>
          ) : filteredStores.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-700 dark:bg-zinc-900">
              <p className="font-display text-base font-bold text-zinc-900 dark:text-white">
                Nenhuma loja encontrada com esses filtros
              </p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Tente limpar a busca ou selecionar outra categoria.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId('all');
                  setOnlyOpen(false);
                  setFreeDelivery(false);
                  setFastDelivery(false);
                  setTopRated(false);
                  setMaxFee('all');
                  handleSearchChange('');
                }}
                className="mt-4 rounded-xl bg-[#EA1D2C] px-4 py-2 text-xs font-bold text-white hover:bg-[#c81623]"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div
              className={
                filteredStores.length === 1
                  ? 'mx-auto grid max-w-xl gap-5'
                  : 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3'
              }
            >
              {filteredStores.map((store) => {
                const catName =
                  categoryMap.get(store.categoriaId)?.nome.split('/')[0].trim() || 'Delivery';
                const closed = !store.aberto || store.status !== 'aberta';
                return (
                  <Link
                    key={store.id}
                    to={`/cardapio/${store.slug}`}
                    className="group overflow-hidden rounded-2xl border border-zinc-200 bg-white transition-all hover:border-zinc-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                  >
                    <div className="relative h-40 overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                      <ResilientImage
                        src={store.bannerUrl || store.logoUrl}
                        alt={store.nome}
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                          closed ? 'grayscale opacity-70' : ''
                        }`}
                      />
                      {closed && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                          <span className="rounded-lg bg-zinc-900/90 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                            {store.status === 'pausada' ? 'Pausada' : 'Fechada'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-start gap-3.5 p-4">
                      <ResilientImage
                        src={store.logoUrl}
                        alt={`Logo ${store.nome}`}
                        className="h-12 w-12 shrink-0 rounded-xl border border-zinc-200 object-cover dark:border-zinc-700"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate font-display text-base font-bold text-zinc-900 group-hover:text-[#EA1D2C] dark:text-white">
                            {store.nome}
                          </h3>
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
                            <Star className="h-3.5 w-3.5 fill-current" />
                            {store.avaliacao.toFixed(1)}
                          </span>
                        </div>

                        <p className="mt-1 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                          {catName} ·{' '}
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <Clock className="inline h-3 w-3" /> {store.tempoMedio} min
                          </span>{' '}
                          ·{' '}
                          <span
                            className={
                              store.taxaEntrega === 0
                                ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                                : 'tabular-nums'
                            }
                          >
                            {store.taxasPorBairro && store.taxasPorBairro.length > 0
                              ? 'Taxa por bairro'
                              : store.taxaEntrega === 0
                              ? 'Entrega Grátis'
                              : `Entrega ${formatBRL(store.taxaEntrega)}`}
                          </span>
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
