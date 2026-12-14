import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChefHat, Copy, Edit3, ExternalLink, MapPin, MessageCircle, Plus, Store as StoreIcon, Trash2, X } from 'lucide-react';
import {
  createStoreInDb,
  deleteStoreInDb,
  fetchAllUsersInDb,
  fetchMerchantData,
  fetchPublicCatalog,
  updateStoreInDb,
} from '@/src/lib/firestoreDb';
import { formatBRL } from '@/src/lib/format';
import { useAuthStore } from '@/src/stores/authStore';
import type {
  Category,
  NeighborhoodDeliveryFee,
  PaymentMethod,
  Store,
  StoreStatus,
  User,
} from '@/src/types/domain';
import { ResilientImage } from '@/src/components/ui/ResilientImage';
import { useToast } from '@/src/components/ui/Toast';
import { ImageCropUpload } from './ImageCropUpload';
import { buildMenuOnlyUrl, copyTextSafely, ShareMenuLinkBar } from './ShareMenuLinkBar';

export function StoresAdminPage() {
  const { showToast } = useToast();
  const currentUser = useAuthStore((s) => s.user);
  const isAdmin = currentUser?.role === 'admin';

  const [stores, setStores] = useState<Store[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [endereco, setEndereco] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [categoriasIds, setCategoriasIds] = useState<string[]>([]);
  const [taxaEntrega, setTaxaEntrega] = useState('5.90');
  const [taxasPorBairro, setTaxasPorBairro] = useState<NeighborhoodDeliveryFee[]>([]);
  const [tempoMedio, setTempoMedio] = useState('35');
  const [abertura, setAbertura] = useState('10:00');
  const [fechamento, setFechamento] = useState('23:00');
  const [status, setStatus] = useState<StoreStatus>('aberta');
  const [pagamentos, setPagamentos] = useState<PaymentMethod[]>(['pix', 'cartao', 'dinheiro']);
  const [logoUrl, setLogoUrl] = useState('/src/assets/images/craft_kitchen_grill_1795729147483.jpg');
  const [bannerUrl, setBannerUrl] = useState('/src/assets/images/hero_smash_burger_1795729144202.jpg');
  const [ownerId, setOwnerId] = useState('');

  const loadAll = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [merchantRes, catalogRes] = await Promise.all([
        fetchMerchantData(currentUser),
        fetchPublicCatalog(),
      ]);
      setStores(merchantRes.stores);
      setCategories(catalogRes.categories);
      if (isAdmin) {
        const usersList = await fetchAllUsersInDb();
        setUsers(usersList);
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditingId(null);
    setNome('');
    setDescricao('');
    setEndereco('');
    setWhatsapp('');
    const firstCat = categories[0]?.id || 'cat-lanches';
    setCategoriaId(firstCat);
    setCategoriasIds(firstCat ? [firstCat] : []);
    setTaxaEntrega('5.90');
    setTaxasPorBairro([]);
    setTempoMedio('35');
    setAbertura('10:00');
    setFechamento('23:00');
    setStatus('aberta');
    setPagamentos(['pix', 'cartao', 'dinheiro']);
    setLogoUrl('/src/assets/images/craft_kitchen_grill_1795729147483.jpg');
    setBannerUrl('/src/assets/images/hero_smash_burger_1795729144202.jpg');
    setOwnerId('');
    setModalOpen(true);
  };

  const openEdit = (store: Store) => {
    setEditingId(store.id);
    setNome(store.nome);
    setDescricao(store.descricao);
    setEndereco(store.endereco);
    setWhatsapp(store.whatsapp || '');
    setCategoriaId(store.categoriaId);
    setCategoriasIds(
      store.categoriasIds && store.categoriasIds.length > 0
        ? store.categoriasIds
        : [store.categoriaId]
    );
    setTaxaEntrega(store.taxaEntrega.toFixed(2));
    setTaxasPorBairro(store.taxasPorBairro ? [...store.taxasPorBairro] : []);
    setTempoMedio(String(store.tempoMedio));
    setAbertura(store.horarioJson.abertura);
    setFechamento(store.horarioJson.fechamento);
    setStatus(store.status);
    setPagamentos(store.pagamentosAceitos);
    setLogoUrl(store.logoUrl);
    setBannerUrl(store.bannerUrl);
    setOwnerId(store.ownerId || '');
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!currentUser) return;
    if (!nome.trim()) {
      showToast('Informe o nome da loja.', 'error');
      return;
    }
    const primaryCat = categoriaId || categories[0]?.id || 'cat-lanches';
    const payload: Partial<Store> = {
      nome: nome.trim(),
      descricao: descricao.trim(),
      endereco: endereco.trim(),
      whatsapp: whatsapp.trim(),
      categoriaId: primaryCat,
      categoriasIds: Array.from(new Set([primaryCat, ...categoriasIds].filter(Boolean))),
      taxaEntrega: Math.max(0, Number(taxaEntrega.replace(',', '.')) || 0),
      taxasPorBairro: taxasPorBairro.filter((t) => t.bairro.trim()),
      tempoMedio: Math.max(5, Number(tempoMedio) || 35),
      horarioJson: { abertura, fechamento },
      status,
      pagamentosAceitos: pagamentos.length > 0 ? pagamentos : (['pix'] as PaymentMethod[]),
      logoUrl,
      bannerUrl,
      ...(isAdmin ? { ownerId: ownerId || null } : {}),
    };

    try {
      if (editingId) {
        const updated = await updateStoreInDb(editingId, currentUser, payload);
        setStores((prev) => prev.map((s) => (s.id === editingId ? updated : s)));
        showToast('Loja atualizada!', 'success');
      } else {
        const created = await createStoreInDb(currentUser, payload);
        setStores((prev) => [...prev, created]);
        showToast('Loja cadastrada!', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar loja.', 'error');
    }
  };

  const togglePayment = (method: PaymentMethod) => {
    setPagamentos((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method]
    );
  };

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedStoreId, setCopiedStoreId] = useState<string | null>(null);

  const handleCopyMenuLink = async (store: Store) => {
    const ok = await copyTextSafely(buildMenuOnlyUrl(store.slug));
    if (ok) {
      setCopiedStoreId(store.id);
      showToast(`Link do cardápio de "${store.nome}" copiado!`, 'success');
      setTimeout(() => setCopiedStoreId((prev) => (prev === store.id ? null : prev)), 2200);
    }
  };

  const handleDeleteStore = async (store: Store) => {
    if (confirmDeleteId !== store.id) {
      setConfirmDeleteId(store.id);
      return;
    }
    try {
      await deleteStoreInDb(store.id);
      setStores((prev) => prev.filter((s) => s.id !== store.id));
      setConfirmDeleteId(null);
      showToast(`Loja "${store.nome}" removida.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao remover loja.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
            Cadastro da Loja Delivery
          </h1>
          <p className="text-sm text-zinc-500">
            Configure os dados da sua loja, categoria, horários, status, formas de pagamento e taxas por bairro.
          </p>
        </div>

        {stores.length === 0 && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA1D2C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#c81623]"
          >
            <Plus className="h-4 w-4" />
            Cadastrar Minha Loja
          </button>
        )}
      </div>

      <ShareMenuLinkBar stores={stores} />

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white dark:bg-zinc-900" />
      ) : stores.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EA1D2C]/10 text-[#EA1D2C]">
            <StoreIcon className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-lg font-bold text-zinc-900 dark:text-white">
            Nenhuma loja cadastrada ainda
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
            Cadastre os dados da sua loja delivery (nome, logo, banner, categoria e taxas de entrega) para liberar o construtor de cardápio.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#c81623]"
          >
            <Plus className="h-4 w-4" />
            Cadastrar Minha Loja Agora
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((store) => (
            <div
              key={store.id}
              className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
            >
              <ResilientImage
                src={store.bannerUrl}
                alt={store.nome}
                className="h-32 w-full object-cover"
              />
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <ResilientImage
                      src={store.logoUrl}
                      alt={store.nome}
                      className="h-11 w-11 rounded-xl object-cover"
                    />
                    <div>
                      <h2 className="font-display text-base font-bold">{store.nome}</h2>
                      <p className="text-xs text-zinc-500">
                        {store.status.toUpperCase()} · Taxa {formatBRL(store.taxaEntrega)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(store)}
                      aria-label={`Editar ${store.nome}`}
                      className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteStore(store)}
                      aria-label={`Excluir ${store.nome}`}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                        confirmDeleteId === store.id
                          ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                          : 'border-zinc-200 text-zinc-500 hover:border-[#EA1D2C]/50 hover:text-[#EA1D2C] dark:border-zinc-700'
                      }`}
                    >
                      {confirmDeleteId === store.id ? 'Confirmar' : <Trash2 className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-zinc-500">{store.endereco}</p>
                {store.whatsapp && (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <MessageCircle className="h-3 w-3" />
                    WhatsApp ativo: {store.whatsapp}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <Link
                    to="/admin/cardapio"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#EA1D2C] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#c81623]"
                  >
                    <ChefHat className="h-3.5 w-3.5" />
                    Cardápio
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleCopyMenuLink(store)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    {copiedStoreId === store.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedStoreId === store.id ? 'Copiado!' : 'Copiar Link'}
                  </button>
                  <Link
                    to={`/cardapio/${store.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
              <h2 className="font-display text-lg font-bold">
                {editingId ? 'Editar Loja' : 'Cadastrar Loja'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-zinc-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              <ImageCropUpload label="Logo da Loja" value={logoUrl} onChange={setLogoUrl} aspectRatio={1} />
              <ImageCropUpload
                label="Banner da Loja"
                value={bannerUrl}
                onChange={setBannerUrl}
                aspectRatio={16 / 9}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">Nome da Loja</label>
                  <input
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">
                    Categoria Principal
                  </label>
                  <select
                    value={categoriaId}
                    onChange={(e) => setCategoriaId(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-zinc-500">
                  Categorias Adicionais (opcional)
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {categories
                    .filter((c) => c.id !== categoriaId)
                    .map((cat) => {
                      const active = categoriasIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            setCategoriasIds((prev) =>
                              active ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                            active
                              ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          {cat.nome.split('/')[0].trim()}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-500">Descrição</label>
                <textarea
                  rows={2}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">Endereço Completo</label>
                  <input
                    value={endereco}
                    onChange={(e) => setEndereco(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">
                    WhatsApp da Loja (receber pedidos)
                  </label>
                  <input
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">
                    Taxa Padrão (R$)
                  </label>
                  <input
                    value={taxaEntrega}
                    onChange={(e) => setTaxaEntrega(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">Tempo (min)</label>
                  <input
                    value={tempoMedio}
                    onChange={(e) => setTempoMedio(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">Abre</label>
                  <input
                    type="time"
                    value={abertura}
                    onChange={(e) => setAbertura(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">Fecha</label>
                  <input
                    type="time"
                    value={fechamento}
                    onChange={(e) => setFechamento(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </div>

              {/* Optional Custom Delivery Fees by Neighborhood */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/50">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-100">
                      <MapPin className="h-3.5 w-3.5 text-[#EA1D2C]" />
                      Taxas Personalizadas por Bairro (opcional)
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Bairros fora da lista usam a taxa padrão de {formatBRL(Number(taxaEntrega.replace(',', '.')) || 0)}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setTaxasPorBairro((prev) => [...prev, { bairro: '', taxa: 5 }])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar Bairro
                  </button>
                </div>

                {taxasPorBairro.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {taxasPorBairro.map((rule, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={rule.bairro}
                          onChange={(e) =>
                            setTaxasPorBairro((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, bairro: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Ex.: Centro, Jardins, Pinheiros..."
                          className="h-9 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                        />
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={rule.taxa}
                          onChange={(e) =>
                            setTaxasPorBairro((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, taxa: Math.max(0, Number(e.target.value) || 0) }
                                  : r
                              )
                            )
                          }
                          placeholder="Taxa R$"
                          className="h-9 w-24 rounded-lg border border-zinc-200 bg-white px-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-900"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setTaxasPorBairro((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remover taxa do bairro"
                          className="text-zinc-400 hover:text-[#EA1D2C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500">Status da Loja</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StoreStatus)}
                    className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm font-semibold dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    <option value="aberta">Aberta</option>
                    <option value="pausada">Pausada</option>
                    <option value="fechada">Fechada</option>
                  </select>
                </div>

                {isAdmin && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-500">
                      Vincular Lojista (Responsável)
                    </label>
                    <select
                      value={ownerId}
                      onChange={(e) => setOwnerId(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                    >
                      <option value="">Sem vínculo (Gerida pelo Admin)</option>
                      {users
                        .filter((u) => u.role === 'lojista' || u.role === 'admin')
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.nome} ({u.email})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-zinc-500">Formas de pagamento aceitas</p>
                <div className="mt-2 flex gap-2">
                  {(['pix', 'cartao', 'dinheiro'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => togglePayment(method)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold uppercase ${
                        pagamentos.includes(method)
                          ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-bold dark:border-zinc-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                className="rounded-xl bg-[#EA1D2C] px-5 py-2 text-xs font-bold text-white"
              >
                Salvar Loja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
