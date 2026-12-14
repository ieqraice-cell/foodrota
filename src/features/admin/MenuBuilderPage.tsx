import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FolderInput,
  GripVertical,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  bulkMoveProductsCategoryInDb,
  bulkToggleProductsInDb,
  createProductInDb,
  createStoreCategoriesBatchInDb,
  createStoreCategoryInDb,
  deleteProductInDb,
  deleteStoreCategoryInDb,
  duplicateProductInDb,
  fetchMerchantData,
  reorderProductsInDb,
  reorderStoreCategoriesInDb,
  updateProductInDb,
  updateStoreCategoryInDb,
} from '@/src/lib/firestoreDb';
import { formatBRL } from '@/src/lib/format';
import { useAuthStore } from '@/src/stores/authStore';
import type {
  Product,
  ProductOptionGroup,
  ProductTag,
  Store,
  StoreCategory,
} from '@/src/types/domain';
import { ResilientImage } from '@/src/components/ui/ResilientImage';
import { useToast } from '@/src/components/ui/Toast';
import { ProductOptionsModal } from '@/src/features/customer/ProductOptionsModal';
import {
  CATEGORY_PACK_PRESETS,
  QUICK_CATEGORY_SUGGESTIONS,
} from './menuPresets';
import { ProductEditorModal } from './ProductEditorModal';
import { ShareMenuLinkBar } from './ShareMenuLinkBar';

interface MerchantDataResponse {
  stores: Store[];
  storeCategories: StoreCategory[];
  products: Product[];
}

type AvailabilityFilter = 'all' | 'active' | 'paused';
type ViewMode = 'grouped' | 'list';

function normalizeName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function MenuBuilderPage() {
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);

  const [data, setData] = useState<MerchantDataResponse>({
    stores: [],
    storeCategories: [],
    products: [],
  });
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Filters & layout
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grouped');

  // Bulk selection & drag reorder
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTargetCategoryId, setBulkTargetCategoryId] = useState<string>('');
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Store category creation/editing/packs
  const [newCatName, setNewCatName] = useState('');
  const [showPresetsPanel, setShowPresetsPanel] = useState(false);
  const [applyingPresetId, setApplyingPresetId] = useState<string | null>(null);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  // Customer preview modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewCategoryFilter, setPreviewCategoryFilter] = useState<string>('all');
  const [previewItem, setPreviewItem] = useState<Product | null>(null);

  // Product editor modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [formNome, setFormNome] = useState('');
  const [formDescricao, setFormDescricao] = useState('');
  const [formFotoUrl, setFormFotoUrl] = useState(
    '/src/assets/images/burger_classic_smash_1795729144792.jpg'
  );
  const [formPreco, setFormPreco] = useState('34.90');
  const [formPrecoPromo, setFormPrecoPromo] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formDisponivel, setFormDisponivel] = useState(true);
  const [formTempoPreparo, setFormTempoPreparo] = useState('20');
  const [formTags, setFormTags] = useState<ProductTag[]>([]);
  const [formOptionGroups, setFormOptionGroups] = useState<ProductOptionGroup[]>([]);
  const [savingProduct, setSavingProduct] = useState(false);

  const loadMerchantData = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetchMerchantData(user);
      setData(res);
      setSelectedStoreId((prev) =>
        prev && res.stores.some((s) => s.id === prev) ? prev : res.stores[0]?.id || ''
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao carregar lojas.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    void loadMerchantData();
  }, [loadMerchantData]);

  const activeStore = useMemo(
    () => data.stores.find((s) => s.id === selectedStoreId) || null,
    [data.stores, selectedStoreId]
  );

  const storeCategories = useMemo(
    () =>
      data.storeCategories
        .filter((c) => c.storeId === selectedStoreId)
        .sort((a, b) => a.ordem - b.ordem),
    [data.storeCategories, selectedStoreId]
  );

  const allStoreProducts = useMemo(
    () =>
      data.products
        .filter((p) => p.storeId === selectedStoreId)
        .sort((a, b) => a.ordem - b.ordem),
    [data.products, selectedStoreId]
  );

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    storeCategories.forEach((c) => map.set(c.id, c.nome));
    return map;
  }, [storeCategories]);

  const categoryCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of allStoreProducts) {
      const key = categoryNameMap.has(p.categoryId) ? p.categoryId : '__uncategorized__';
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [allStoreProducts, categoryNameMap]);

  const uncategorizedCount = categoryCountMap.get('__uncategorized__') || 0;

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allStoreProducts.filter((p) => {
      if (activeCategoryFilter === '__uncategorized__') {
        if (categoryNameMap.has(p.categoryId)) return false;
      } else if (activeCategoryFilter !== 'all' && p.categoryId !== activeCategoryFilter) {
        return false;
      }
      if (availabilityFilter === 'active' && !p.disponivel) return false;
      if (availabilityFilter === 'paused' && p.disponivel) return false;
      if (q && !`${p.nome} ${p.descricao}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allStoreProducts, activeCategoryFilter, availabilityFilter, searchTerm, categoryNameMap]);

  const groupedSections = useMemo(() => {
    const sections: Array<{
      id: string;
      nome: string;
      ativo: boolean;
      isUncategorized?: boolean;
      items: Product[];
    }> = [];

    const catsToShow =
      activeCategoryFilter === 'all'
        ? storeCategories
        : storeCategories.filter((c) => c.id === activeCategoryFilter);

    for (const sc of catsToShow) {
      const items = filteredProducts.filter((p) => p.categoryId === sc.id);
      if (
        items.length > 0 ||
        (activeCategoryFilter === sc.id) ||
        (!searchTerm.trim() && availabilityFilter === 'all')
      ) {
        sections.push({
          id: sc.id,
          nome: sc.nome,
          ativo: sc.ativo,
          items,
        });
      }
    }

    if (activeCategoryFilter === 'all' || activeCategoryFilter === '__uncategorized__') {
      const orphanItems = filteredProducts.filter((p) => !categoryNameMap.has(p.categoryId));
      if (orphanItems.length > 0) {
        sections.push({
          id: '__uncategorized__',
          nome: 'Sem categoria definida',
          ativo: true,
          isUncategorized: true,
          items: orphanItems,
        });
      }
    }

    return sections;
  }, [
    storeCategories,
    filteredProducts,
    activeCategoryFilter,
    searchTerm,
    availabilityFilter,
    categoryNameMap,
  ]);

  const existingCategoryNormalized = useMemo(
    () => new Set(storeCategories.map((c) => normalizeName(c.nome))),
    [storeCategories]
  );

  const metrics = useMemo(() => {
    const activeCats = storeCategories.filter((c) => c.ativo).length;
    const pausedCats = storeCategories.length - activeCats;
    const inStock = allStoreProducts.filter((p) => p.disponivel).length;
    const onPromo = allStoreProducts.filter(
      (p) => typeof p.precoPromo === 'number' && p.precoPromo >= 0 && p.precoPromo < p.preco
    ).length;
    return {
      totalCats: storeCategories.length,
      activeCats,
      pausedCats,
      totalItems: allStoreProducts.length,
      inStock,
      onPromo,
    };
  }, [storeCategories, allStoreProducts]);

  // Keep bulk target category valid
  useEffect(() => {
    if (storeCategories.length === 0) {
      setBulkTargetCategoryId('');
    } else if (!storeCategories.some((c) => c.id === bulkTargetCategoryId)) {
      setBulkTargetCategoryId(storeCategories[0].id);
    }
  }, [storeCategories, bulkTargetCategoryId]);

  // Store Categories CRUD & Presets
  const handleAddCategory = async (customName?: string): Promise<string | null> => {
    const nameToCreate = (customName ?? newCatName).trim();
    if (!selectedStoreId || !nameToCreate) return null;

    if (existingCategoryNormalized.has(normalizeName(nameToCreate))) {
      showToast(`A categoria "${nameToCreate}" já existe neste cardápio.`, 'info');
      return null;
    }

    try {
      const nextOrdem =
        storeCategories.reduce((max, c) => Math.max(max, c.ordem), 0) + 1;
      const created = await createStoreCategoryInDb(selectedStoreId, nameToCreate, nextOrdem);
      setData((prev) => ({
        ...prev,
        storeCategories: [...prev.storeCategories, created],
      }));
      if (!customName) setNewCatName('');
      showToast(`Categoria "${created.nome}" criada!`, 'success');
      return created.id;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar categoria.', 'error');
      return null;
    }
  };

  const handleApplyCategoryPack = async (packId: string, names: string[]) => {
    if (!selectedStoreId || applyingPresetId) return;
    const missing = names.filter((n) => !existingCategoryNormalized.has(normalizeName(n)));
    if (missing.length === 0) {
      showToast('Todas as categorias deste pacote já estão no seu cardápio.', 'info');
      return;
    }

    setApplyingPresetId(packId);
    try {
      const startOrdem =
        storeCategories.reduce((max, c) => Math.max(max, c.ordem), 0) + 1;
      const created = await createStoreCategoriesBatchInDb(selectedStoreId, missing, startOrdem);
      setData((prev) => ({
        ...prev,
        storeCategories: [...prev.storeCategories, ...created],
      }));
      showToast(`${created.length} categoria(s) adicionada(s) ao cardápio!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao aplicar pacote.', 'error');
    } finally {
      setApplyingPresetId(null);
    }
  };

  const handleToggleCategoryActive = async (cat: StoreCategory) => {
    if (!selectedStoreId) return;
    try {
      const updated = await updateStoreCategoryInDb(selectedStoreId, cat.id, {
        ativo: !cat.ativo,
      });
      setData((prev) => ({
        ...prev,
        storeCategories: prev.storeCategories.map((c) => (c.id === cat.id ? updated : c)),
      }));
      showToast(
        updated.ativo
          ? `Categoria "${cat.nome}" visível para clientes.`
          : `Categoria "${cat.nome}" pausada no cardápio público.`,
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar categoria.', 'error');
    }
  };

  const moveCategoryStep = async (catId: string, dir: -1 | 1) => {
    if (!selectedStoreId) return;
    const list = [...storeCategories];
    const idx = list.findIndex((c) => c.id === catId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(nextIdx, 0, moved);

    const orderedIds = list.map((c) => c.id);
    setData((prev) => ({
      ...prev,
      storeCategories: prev.storeCategories.map((c) => {
        const orderIdx = orderedIds.indexOf(c.id);
        return orderIdx >= 0 ? { ...c, ordem: orderIdx + 1 } : c;
      }),
    }));

    try {
      await reorderStoreCategoriesInDb(selectedStoreId, orderedIds);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao reordenar categorias.', 'error');
      void loadMerchantData();
    }
  };

  const handleRenameCategory = async (catId: string) => {
    if (!selectedStoreId || !editingCatName.trim()) return;
    try {
      const updated = await updateStoreCategoryInDb(selectedStoreId, catId, {
        nome: editingCatName.trim(),
      });
      setData((prev) => ({
        ...prev,
        storeCategories: prev.storeCategories.map((c) => (c.id === catId ? updated : c)),
      }));
      setEditingCatId(null);
      showToast('Categoria renomeada.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao renomear.', 'error');
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    if (!selectedStoreId) return;
    try {
      await deleteStoreCategoryInDb(selectedStoreId, catId);
      setData((prev) => ({
        ...prev,
        storeCategories: prev.storeCategories.filter((c) => c.id !== catId),
      }));
      if (activeCategoryFilter === catId) {
        setActiveCategoryFilter('all');
      }
      setConfirmDeleteCatId(null);
      showToast('Categoria removida.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao remover categoria.', 'error');
    }
  };

  // Product Form Open
  const openCreateModal = (preselectedCatId?: string) => {
    const defaultCat =
      preselectedCatId ||
      (activeCategoryFilter !== 'all' && activeCategoryFilter !== '__uncategorized__'
        ? activeCategoryFilter
        : storeCategories[0]?.id || '');

    setEditingProductId(null);
    setFormNome('');
    setFormDescricao('');
    setFormFotoUrl('/src/assets/images/burger_classic_smash_1795729144792.jpg');
    setFormPreco('34.90');
    setFormPrecoPromo('');
    setFormCategoryId(defaultCat);
    setFormDisponivel(true);
    setFormTempoPreparo('20');
    setFormTags([]);
    setFormOptionGroups([]);
    setEditorOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProductId(product.id);
    setFormNome(product.nome);
    setFormDescricao(product.descricao);
    setFormFotoUrl(product.fotoUrl);
    setFormPreco(product.preco.toFixed(2));
    setFormPrecoPromo(product.precoPromo ? product.precoPromo.toFixed(2) : '');
    setFormCategoryId(product.categoryId);
    setFormDisponivel(product.disponivel);
    setFormTempoPreparo(String(product.tempoPreparo));
    setFormTags([...product.tags]);
    setFormOptionGroups(JSON.parse(JSON.stringify(product.optionGroups)));
    setEditorOpen(true);
  };

  const handleSaveProduct = async () => {
    if (!selectedStoreId || !formNome.trim()) {
      showToast('Informe o nome do produto.', 'error');
      return;
    }
    const preco = Number(formPreco.replace(',', '.'));
    const precoPromo = formPrecoPromo.trim() ? Number(formPrecoPromo.replace(',', '.')) : null;
    if (!Number.isFinite(preco) || preco < 0) {
      showToast('Informe um preço válido.', 'error');
      return;
    }
    if (precoPromo !== null && (!Number.isFinite(precoPromo) || precoPromo < 0 || precoPromo >= preco)) {
      showToast('O preço promocional deve ser menor que o preço original.', 'error');
      return;
    }

    setSavingProduct(true);
    try {
      const payload: Partial<Product> = {
        storeId: selectedStoreId,
        categoryId: formCategoryId || storeCategories[0]?.id || '',
        nome: formNome.trim(),
        descricao: formDescricao.trim(),
        fotoUrl: formFotoUrl.trim(),
        preco,
        precoPromo: precoPromo !== null && Number.isFinite(precoPromo) ? precoPromo : null,
        disponivel: formDisponivel,
        tempoPreparo: Math.max(1, Number(formTempoPreparo) || 20),
        tags: formTags,
        optionGroups: formOptionGroups,
      };

      if (editingProductId) {
        const updated = await updateProductInDb(selectedStoreId, editingProductId, payload);
        setData((prev) => ({
          ...prev,
          products: prev.products.map((p) => (p.id === editingProductId ? updated : p)),
        }));
        showToast('Item atualizado com sucesso!', 'success');
      } else {
        const nextOrdem =
          data.products.filter((p) => p.storeId === selectedStoreId).length + 1;
        const created = await createProductInDb(selectedStoreId, payload, nextOrdem);
        setData((prev) => ({
          ...prev,
          products: [...prev.products, created],
        }));
        showToast('Item adicionado ao cardápio!', 'success');
      }
      setEditorOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar produto.', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleAvailability = async (product: Product) => {
    try {
      const updated = await updateProductInDb(product.storeId, product.id, {
        disponivel: !product.disponivel,
      });
      setData((prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === product.id ? updated : p)),
      }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao alterar disponibilidade.', 'error');
    }
  };

  const handleDuplicate = async (productId: string) => {
    const orig = data.products.find((p) => p.id === productId);
    if (!orig) return;
    try {
      const nextOrdem =
        data.products.filter((p) => p.storeId === orig.storeId).length + 1;
      const duplicated = await duplicateProductInDb(orig.storeId, orig, nextOrdem);
      setData((prev) => ({ ...prev, products: [...prev.products, duplicated] }));
      showToast('Item duplicado!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao duplicar item.', 'error');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!selectedStoreId) return;
    try {
      await deleteProductInDb(selectedStoreId, productId);
      setData((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
      }));
      setSelectedIds((prev) => prev.filter((id) => id !== productId));
      showToast('Item removido.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao remover item.', 'error');
    }
  };

  const handleBulkToggle = async (disponivel: boolean) => {
    if (!selectedStoreId || selectedIds.length === 0) return;
    try {
      await bulkToggleProductsInDb(selectedStoreId, selectedIds, disponivel);
      const idSet = new Set(selectedIds);
      setData((prev) => ({
        ...prev,
        products: prev.products.map((p) => (idSet.has(p.id) ? { ...p, disponivel } : p)),
      }));
      setSelectedIds([]);
      showToast(
        disponivel ? 'Itens selecionados ativados!' : 'Itens selecionados pausados!',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro na ação em massa.', 'error');
    }
  };

  const handleBulkMoveCategory = async () => {
    if (!selectedStoreId || selectedIds.length === 0 || !bulkTargetCategoryId) return;
    try {
      await bulkMoveProductsCategoryInDb(selectedStoreId, selectedIds, bulkTargetCategoryId);
      const idSet = new Set(selectedIds);
      setData((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          idSet.has(p.id) ? { ...p, categoryId: bulkTargetCategoryId } : p
        ),
      }));
      const targetName = categoryNameMap.get(bulkTargetCategoryId) || 'nova categoria';
      setSelectedIds([]);
      showToast(`Itens movidos para "${targetName}"!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao mover itens.', 'error');
    }
  };

  const persistReorder = async (reorderedSubset: Product[]) => {
    if (!selectedStoreId) return;
    // Merge reordered subset back into full product order
    const subsetIds = new Set(reorderedSubset.map((p) => p.id));
    let subCursor = 0;
    const mergedFullList = allStoreProducts.map((p) =>
      subsetIds.has(p.id) ? reorderedSubset[subCursor++] : p
    );
    const orderedIds = mergedFullList.map((p) => p.id);

    setData((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        const idx = orderedIds.indexOf(p.id);
        return idx >= 0 ? { ...p, ordem: idx + 1 } : p;
      }),
    }));
    await reorderProductsInDb(selectedStoreId, orderedIds);
  };

  const handleDropReorder = async (targetId: string, scopeList: Product[]) => {
    if (!draggedId || draggedId === targetId) return;
    const list = [...scopeList];
    const fromIdx = list.findIndex((p) => p.id === draggedId);
    const toIdx = list.findIndex((p) => p.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDraggedId(null);
    await persistReorder(list);
    showToast('Ordem de exibição salva.', 'success');
  };

  const moveStep = async (productId: string, dir: -1 | 1, scopeList: Product[]) => {
    const list = [...scopeList];
    const idx = list.findIndex((p) => p.id === productId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(nextIdx, 0, moved);
    await persistReorder(list);
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredProducts.map((p) => p.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const activeCategoryLabel =
    activeCategoryFilter === 'all'
      ? null
      : activeCategoryFilter === '__uncategorized__'
      ? 'Sem categoria'
      : categoryNameMap.get(activeCategoryFilter) || null;

  const renderProductRow = (product: Product, index: number, scopeList: Product[]) => {
    const checked = selectedIds.includes(product.id);
    const hasPromo =
      typeof product.precoPromo === 'number' &&
      product.precoPromo >= 0 &&
      product.precoPromo < product.preco;
    const discountPct = hasPromo
      ? Math.round(((product.preco - product.precoPromo!) / product.preco) * 100)
      : 0;

    return (
      <div
        key={product.id}
        draggable
        onDragStart={() => setDraggedId(product.id)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => void handleDropReorder(product.id, scopeList)}
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-800/35 ${
          draggedId === product.id ? 'bg-red-50/40 opacity-60 dark:bg-red-950/20' : ''
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={() =>
              setSelectedIds((prev) =>
                checked ? prev.filter((id) => id !== product.id) : [...prev, product.id]
              )
            }
            aria-label={`Selecionar ${product.nome}`}
            className="text-zinc-400 hover:text-[#EA1D2C] shrink-0"
          >
            {checked ? (
              <CheckSquare className="h-4 w-4 text-[#EA1D2C]" />
            ) : (
              <Square className="h-4 w-4" />
            )}
          </button>

          <span
            title="Arraste para reordenar"
            className="cursor-grab text-zinc-300 hover:text-zinc-600 dark:text-zinc-600 dark:hover:text-zinc-300 shrink-0"
          >
            <GripVertical className="h-4 w-4" />
          </span>

          <ResilientImage
            src={product.fotoUrl}
            alt={product.nome}
            className={`h-14 w-14 shrink-0 rounded-xl border border-zinc-200 object-cover dark:border-zinc-700 ${
              !product.disponivel ? 'grayscale opacity-65' : ''
            }`}
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="truncate font-display text-sm font-bold text-zinc-900 dark:text-white">
                {product.nome}
              </h3>
              {viewMode === 'list' && (
                <span className="text-[11px] font-medium text-zinc-400">
                  · {categoryNameMap.get(product.categoryId) || 'Sem categoria'}
                </span>
              )}
              {hasPromo && discountPct > 0 && (
                <span className="text-[11px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  · -{discountPct}% OFF
                </span>
              )}
            </div>
            {product.descricao && (
              <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                {product.descricao}
              </p>
            )}
            <p className="mt-1 text-xs font-bold tabular-nums text-zinc-800 dark:text-zinc-200">
              {hasPromo ? (
                <>
                  <span className="text-[#EA1D2C]">{formatBRL(product.precoPromo!)}</span>{' '}
                  <span className="font-normal text-zinc-400 line-through">
                    {formatBRL(product.preco)}
                  </span>
                </>
              ) : (
                formatBRL(product.preco)
              )}
              <span className="ml-2 font-normal text-zinc-400">
                · {product.tempoPreparo} min
                {product.optionGroups.length > 0
                  ? ` · ${product.optionGroups.length} grupo(s) de adicionais`
                  : ''}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => void moveStep(product.id, -1, scopeList)}
            aria-label={`Mover ${product.nome} para cima`}
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === scopeList.length - 1}
            onClick={() => void moveStep(product.id, 1, scopeList)}
            aria-label={`Mover ${product.nome} para baixo`}
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleToggleAvailability(product)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              product.disponivel
                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
            }`}
          >
            {product.disponivel ? 'Em estoque' : 'Esgotado'}
          </button>

          <button
            type="button"
            onClick={() => void handleDuplicate(product.id)}
            title="Duplicar item"
            aria-label={`Duplicar ${product.nome}`}
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => openEditModal(product)}
            title="Editar item"
            aria-label={`Editar ${product.nome}`}
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleDeleteProduct(product.id)}
            title="Excluir item"
            aria-label={`Excluir ${product.nome}`}
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:border-red-300 hover:text-[#EA1D2C] dark:border-zinc-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
            Construtor de Cardápio
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Organize categorias estratégicas, adicione pacotes prontos, ordene pratos e personalize adicionais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Selecionar loja para editar cardápio"
            value={selectedStoreId}
            onChange={(e) => {
              setSelectedStoreId(e.target.value);
              setSelectedIds([]);
              setActiveCategoryFilter('all');
              setConfirmDeleteCatId(null);
            }}
            className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-semibold dark:border-zinc-700 dark:bg-zinc-900"
          >
            {data.stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!activeStore}
            onClick={() => {
              setPreviewCategoryFilter('all');
              setPreviewOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-800 hover:border-zinc-300 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0"
          >
            <Eye className="h-4 w-4" />
            Pré-visualizar Cardápio
          </button>

          <button
            type="button"
            disabled={!activeStore}
            onClick={() => openCreateModal()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#EA1D2C] px-4 text-xs font-bold text-white hover:bg-[#c81623] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {activeCategoryLabel ? `Novo em ${activeCategoryLabel}` : 'Novo Item'}
          </button>
        </div>
      </div>

      {activeStore && (
        <ShareMenuLinkBar
          stores={[activeStore]}
          selectedStoreId={activeStore.id}
        />
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white dark:bg-zinc-900" />
      ) : !activeStore ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <p className="font-display text-base font-bold text-zinc-900 dark:text-white">
            Nenhuma loja cadastrada ainda.
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            Primeiro cadastre os dados da sua loja delivery para começar a criar seu cardápio.
          </p>
          <Link
            to="/admin/lojas"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#c81623]"
          >
            <Plus className="h-4 w-4" />
            Cadastrar Minha Loja
          </Link>
        </div>
      ) : (
        <>
          {/* Compact Store Menu Summary Bar */}
          <div className="grid grid-cols-2 divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Categorias
              </p>
              <p className="mt-0.5 font-display text-lg font-extrabold tabular-nums text-zinc-900 dark:text-white">
                {metrics.totalCats}{' '}
                <span className="text-xs font-semibold text-zinc-500">
                  ({metrics.activeCats} ativa{metrics.activeCats === 1 ? '' : 's'}
                  {metrics.pausedCats > 0 ? ` · ${metrics.pausedCats} pausada` : ''})
                </span>
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Itens no Cardápio
              </p>
              <p className="mt-0.5 font-display text-lg font-extrabold tabular-nums text-zinc-900 dark:text-white">
                {metrics.totalItems}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Em Estoque
              </p>
              <p className="mt-0.5 font-display text-lg font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                {metrics.inStock}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Em Promoção
              </p>
              <p className="mt-0.5 font-display text-lg font-extrabold tabular-nums text-[#EA1D2C]">
                {metrics.onPromo}
              </p>
            </div>
          </div>

          {/* 2-Column Workspace: Left Categories Rail + Right Products Workspace */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* LEFT: Categorias Tops */}
            <aside className="lg:col-span-5 xl:col-span-4">
              <section className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                <div className="border-b border-zinc-200 p-4 dark:border-zinc-800">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                        Categorias do Cardápio
                      </h2>
                      <p className="text-xs text-zinc-500">
                        Clique para filtrar, ordene ou pause seções.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPresetsPanel((prev) => !prev)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        showPresetsPanel
                          ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-[#EA1D2C] hover:text-[#EA1D2C] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Pacotes Tops
                    </button>
                  </div>

                  {/* Quick Add Form */}
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddCategory();
                        }
                      }}
                      placeholder="Nova categoria (ex: Combos)"
                      className="h-9 min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:focus:bg-zinc-900"
                    />
                    <button
                      type="button"
                      disabled={!newCatName.trim()}
                      onClick={() => void handleAddCategory()}
                      className="inline-flex h-9 items-center gap-1 rounded-xl bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Criar
                    </button>
                  </div>

                  {/* Category Templates / Quick Suggestions Drawer */}
                  {showPresetsPanel && (
                    <div className="mt-3 space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Pacotes prontos por estilo de loja
                        </p>
                        <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                          {CATEGORY_PACK_PRESETS.map((pack) => {
                            const missingCount = pack.categories.filter(
                              (n) => !existingCategoryNormalized.has(normalizeName(n))
                            ).length;
                            const isApplying = applyingPresetId === pack.id;
                            return (
                              <button
                                key={pack.id}
                                type="button"
                                disabled={missingCount === 0 || Boolean(applyingPresetId)}
                                onClick={() =>
                                  void handleApplyCategoryPack(pack.id, pack.categories)
                                }
                                className="flex flex-col items-start rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-left transition-colors hover:border-[#EA1D2C] disabled:opacity-55 dark:border-zinc-700 dark:bg-zinc-800/60"
                              >
                                <div className="flex w-full items-center justify-between gap-1">
                                  <span className="text-xs font-bold text-zinc-900 dark:text-white">
                                    {pack.label}
                                  </span>
                                  <span className="text-[10px] font-bold tabular-nums text-[#EA1D2C]">
                                    {isApplying
                                      ? '...'
                                      : missingCount === 0
                                      ? 'Aplicado'
                                      : `+${missingCount}`}
                                  </span>
                                </div>
                                <span className="mt-0.5 text-[11px] text-zinc-500">
                                  {pack.subtitle}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Atalhos populares (1 clique)
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {QUICK_CATEGORY_SUGGESTIONS.map((sug) => {
                            const exists = existingCategoryNormalized.has(normalizeName(sug));
                            return (
                              <button
                                key={sug}
                                type="button"
                                disabled={exists}
                                onClick={() => void handleAddCategory(sug)}
                                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-[#EA1D2C] hover:text-[#EA1D2C] disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:disabled:bg-emerald-950/40 dark:disabled:text-emerald-300"
                              >
                                {exists ? `✓ ${sug}` : `+ ${sug}`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Category Filter & Sort List */}
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  <button
                    type="button"
                    onClick={() => setActiveCategoryFilter('all')}
                    className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold transition-colors ${
                      activeCategoryFilter === 'all'
                        ? 'bg-[#EA1D2C]/8 text-[#EA1D2C]'
                        : 'text-zinc-700 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Layers className="h-3.5 w-3.5" />
                      Todo o cardápio
                    </span>
                    <span className="tabular-nums text-zinc-400">
                      {allStoreProducts.length}
                    </span>
                  </button>

                  {storeCategories.map((cat, idx) => {
                    const count = categoryCountMap.get(cat.id) || 0;
                    const isSelected = activeCategoryFilter === cat.id;
                    const isEditing = editingCatId === cat.id;
                    const isConfirmDelete = confirmDeleteCatId === cat.id;

                    return (
                      <div
                        key={cat.id}
                        className={`px-3 py-2 transition-colors ${
                          isSelected
                            ? 'bg-[#EA1D2C]/8'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          {isEditing ? (
                            <div className="flex flex-1 items-center gap-1.5">
                              <input
                                value={editingCatName}
                                onChange={(e) => setEditingCatName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleRenameCategory(cat.id);
                                  } else if (e.key === 'Escape') {
                                    setEditingCatId(null);
                                  }
                                }}
                                autoFocus
                                className="h-7 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2 text-xs font-semibold focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-600 dark:bg-zinc-950"
                              />
                              <button
                                type="button"
                                onClick={() => void handleRenameCategory(cat.id)}
                                aria-label="Salvar nome"
                                className="rounded-md bg-emerald-600 p-1 text-white"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCatId(null)}
                                aria-label="Cancelar edição"
                                className="rounded-md p-1 text-zinc-400 hover:text-zinc-700"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setActiveCategoryFilter(cat.id)}
                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                              >
                                <span
                                  className={`truncate text-xs font-bold ${
                                    isSelected
                                      ? 'text-[#EA1D2C]'
                                      : cat.ativo
                                      ? 'text-zinc-800 dark:text-zinc-100'
                                      : 'text-zinc-400 line-through'
                                  }`}
                                >
                                  {cat.nome}
                                </span>
                                <span className="text-[11px] font-semibold tabular-nums text-zinc-400 shrink-0">
                                  ({count})
                                </span>
                                {!cat.ativo && (
                                  <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400 shrink-0">
                                    Pausada
                                  </span>
                                )}
                              </button>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => void moveCategoryStep(cat.id, -1)}
                                  title="Subir categoria"
                                  aria-label={`Mover ${cat.nome} para cima`}
                                  className="rounded p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 disabled:opacity-25 dark:hover:bg-zinc-700"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === storeCategories.length - 1}
                                  onClick={() => void moveCategoryStep(cat.id, 1)}
                                  title="Descer categoria"
                                  aria-label={`Mover ${cat.nome} para baixo`}
                                  className="rounded p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 disabled:opacity-25 dark:hover:bg-zinc-700"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleCategoryActive(cat)}
                                  title={
                                    cat.ativo
                                      ? 'Pausar categoria no cardápio público'
                                      : 'Reativar categoria no cardápio público'
                                  }
                                  aria-label={
                                    cat.ativo ? `Pausar ${cat.nome}` : `Ativar ${cat.nome}`
                                  }
                                  className={`rounded p-1 ${
                                    cat.ativo
                                      ? 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40'
                                      : 'text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/40'
                                  }`}
                                >
                                  {cat.ativo ? (
                                    <Eye className="h-3.5 w-3.5" />
                                  ) : (
                                    <EyeOff className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatId(cat.id);
                                    setEditingCatName(cat.nome);
                                    setConfirmDeleteCatId(null);
                                  }}
                                  title="Renomear categoria"
                                  aria-label={`Editar ${cat.nome}`}
                                  className="rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (count === 0) {
                                      void handleDeleteCategory(cat.id);
                                    } else {
                                      setConfirmDeleteCatId(isConfirmDelete ? null : cat.id);
                                    }
                                  }}
                                  title="Excluir categoria"
                                  aria-label={`Remover ${cat.nome}`}
                                  className="rounded p-1 text-zinc-400 hover:text-[#EA1D2C]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>

                        {isConfirmDelete && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-2 text-[11px] dark:border-red-900/60 dark:bg-red-950/30">
                            <span className="font-medium text-red-800 dark:text-red-200">
                              Esta categoria tem {count} {count === 1 ? 'item' : 'itens'}. Remover mesmo assim?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCatId(null)}
                                className="rounded px-2 py-0.5 font-semibold text-zinc-600 hover:bg-white dark:text-zinc-300 dark:hover:bg-zinc-800"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteCategory(cat.id)}
                                className="rounded bg-[#EA1D2C] px-2 py-0.5 font-bold text-white"
                              >
                                Remover
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {uncategorizedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveCategoryFilter('__uncategorized__')}
                      className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold transition-colors ${
                        activeCategoryFilter === '__uncategorized__'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                          : 'text-amber-700 hover:bg-amber-50/60 dark:text-amber-300 dark:hover:bg-amber-950/20'
                      }`}
                    >
                      <span>Sem categoria definida</span>
                      <span className="tabular-nums">{uncategorizedCount}</span>
                    </button>
                  )}
                </div>
              </section>
            </aside>

            {/* RIGHT: Main Products Workspace */}
            <div className="space-y-4 lg:col-span-7 xl:col-span-8">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[180px] flex-1 max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar prato ou ingrediente..."
                      className="h-9 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-9 pr-3 text-xs focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>

                  <div className="flex items-center rounded-xl border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800">
                    {(
                      [
                        { id: 'all', label: 'Todos' },
                        { id: 'active', label: 'Em estoque' },
                        { id: 'paused', label: 'Esgotados' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvailabilityFilter(opt.id)}
                        className={`rounded-lg px-2.5 py-1 transition-colors whitespace-nowrap ${
                          availabilityFilter === opt.id
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-white'
                            : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {filteredProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleSelectAllVisible}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 whitespace-nowrap"
                    >
                      {filteredProducts.every((p) => selectedIds.includes(p.id))
                        ? 'Desmarcar'
                        : 'Selecionar tudo'}
                    </button>
                  )}

                  <div className="flex items-center rounded-xl border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-800">
                    <button
                      type="button"
                      onClick={() => setViewMode('grouped')}
                      title="Agrupado por categoria"
                      aria-label="Visualização agrupada por categoria"
                      className={`rounded-lg p-1.5 ${
                        viewMode === 'grouped'
                          ? 'bg-white text-[#EA1D2C] shadow-xs dark:bg-zinc-900'
                          : 'text-zinc-500'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      title="Lista completa"
                      aria-label="Visualização em lista completa"
                      className={`rounded-lg p-1.5 ${
                        viewMode === 'list'
                          ? 'bg-white text-[#EA1D2C] shadow-xs dark:bg-zinc-900'
                          : 'text-zinc-500'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Bulk Actions Bar */}
              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
                  <span className="text-xs font-bold tabular-nums text-zinc-700 dark:text-zinc-200">
                    {selectedIds.length} item(ns) selecionado(s)
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleBulkToggle(true)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                    >
                      Ativar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkToggle(false)}
                      className="rounded-lg bg-zinc-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
                    >
                      Pausar
                    </button>

                    {storeCategories.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="Mover itens selecionados para categoria"
                          value={bulkTargetCategoryId}
                          onChange={(e) => setBulkTargetCategoryId(e.target.value)}
                          className="h-8 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
                        >
                          {storeCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleBulkMoveCategory()}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-bold text-zinc-700 hover:border-[#EA1D2C] hover:text-[#EA1D2C] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
                        >
                          <FolderInput className="h-3.5 w-3.5" />
                          Mover
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-xs font-semibold text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      Limpar
                    </button>
                  </div>
                </div>
              )}

              {/* Products Content */}
              {allStoreProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
                  <p className="font-display text-base font-bold text-zinc-900 dark:text-white">
                    Nenhum item cadastrado neste cardápio
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Escolha um pacote de categorias ao lado ou adicione seu primeiro prato agora.
                  </p>
                  <button
                    type="button"
                    onClick={() => openCreateModal()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#EA1D2C] px-4 py-2 text-xs font-bold text-white hover:bg-[#c81623]"
                  >
                    <Plus className="h-4 w-4" />
                    Adicionar Primeiro Item
                  </button>
                </div>
              ) : viewMode === 'list' ? (
                filteredProducts.length === 0 ? (
                  <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
                    <p className="text-sm font-semibold text-zinc-500">
                      Nenhum prato encontrado para este filtro.
                    </p>
                  </div>
                ) : (
                  <section className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
                    {filteredProducts.map((product, index) =>
                      renderProductRow(product, index, filteredProducts)
                    )}
                  </section>
                )
              ) : groupedSections.length === 0 ? (
                <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
                  <p className="text-sm font-semibold text-zinc-500">
                    Nenhum item ou categoria corresponde ao filtro atual.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedSections.map((section) => (
                    <section
                      key={section.id}
                      className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                        <div className="flex items-center gap-2.5">
                          <h3 className="font-display text-sm font-extrabold text-zinc-900 dark:text-white">
                            {section.nome}
                          </h3>
                          <span className="text-xs font-semibold tabular-nums text-zinc-400">
                            {section.items.length}{' '}
                            {section.items.length === 1 ? 'item' : 'itens'}
                          </span>
                          {!section.ativo && (
                            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                              · Pausada para clientes
                            </span>
                          )}
                        </div>

                        {!section.isUncategorized && (
                          <button
                            type="button"
                            onClick={() => openCreateModal(section.id)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#EA1D2C] hover:underline whitespace-nowrap shrink-0"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Adicionar nesta categoria
                          </button>
                        )}
                      </div>

                      {section.items.length === 0 ? (
                        <div className="flex items-center justify-between px-4 py-5 text-xs text-zinc-500">
                          <span>Nenhum prato cadastrado nesta categoria ainda.</span>
                          {!section.isUncategorized && (
                            <button
                              type="button"
                              onClick={() => openCreateModal(section.id)}
                              className="font-bold text-[#EA1D2C] hover:underline"
                            >
                              + Criar primeiro item
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                          {section.items.map((product, index) =>
                            renderProductRow(product, index, section.items)
                          )}
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Product Add/Edit Modal */}
      <ProductEditorModal
        open={editorOpen}
        editingProductId={editingProductId}
        storeCategories={storeCategories}
        formNome={formNome}
        setFormNome={setFormNome}
        formDescricao={formDescricao}
        setFormDescricao={setFormDescricao}
        formFotoUrl={formFotoUrl}
        setFormFotoUrl={setFormFotoUrl}
        formPreco={formPreco}
        setFormPreco={setFormPreco}
        formPrecoPromo={formPrecoPromo}
        setFormPrecoPromo={setFormPrecoPromo}
        formCategoryId={formCategoryId}
        setFormCategoryId={setFormCategoryId}
        formDisponivel={formDisponivel}
        setFormDisponivel={setFormDisponivel}
        formTempoPreparo={formTempoPreparo}
        setFormTempoPreparo={setFormTempoPreparo}
        formTags={formTags}
        setFormTags={setFormTags}
        formOptionGroups={formOptionGroups}
        setFormOptionGroups={setFormOptionGroups}
        savingProduct={savingProduct}
        onQuickCreateCategory={(name) => handleAddCategory(name)}
        onClose={() => setEditorOpen(false)}
        onSave={() => void handleSaveProduct()}
      />

      {/* Customer Menu Preview Modal */}
      {previewOpen && activeStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-[#F5F5F7] shadow-2xl dark:border-zinc-800 dark:bg-[#0E0E10]">
            <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#EA1D2C]">
                  Pré-visualização como Cliente (apenas categorias ativas)
                </span>
                <h2 className="font-display text-lg font-extrabold text-zinc-900 dark:text-white">
                  {activeStore.nome}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Fechar pré-visualização"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-200 bg-white px-6 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setPreviewCategoryFilter('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                  previewCategoryFilter === 'all'
                    ? 'bg-[#EA1D2C] text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                Todo o cardápio
              </button>
              {storeCategories
                .filter((sc) => sc.ativo && allStoreProducts.some((p) => p.categoryId === sc.id))
                .map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setPreviewCategoryFilter(sc.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                      previewCategoryFilter === sc.id
                        ? 'bg-[#EA1D2C] text-white'
                        : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {sc.nome}
                  </button>
                ))}
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {storeCategories
                .filter(
                  (sc) =>
                    sc.ativo &&
                    (previewCategoryFilter === 'all' || previewCategoryFilter === sc.id)
                )
                .map((sc) => {
                  const catItems = allStoreProducts.filter((p) => p.categoryId === sc.id);
                  if (catItems.length === 0) return null;
                  return (
                    <div key={sc.id}>
                      <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                        {sc.nome}
                      </h3>
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        {catItems.map((p) => {
                          const hasPromo =
                            typeof p.precoPromo === 'number' &&
                            p.precoPromo >= 0 &&
                            p.precoPromo < p.preco;
                          return (
                            <div
                              key={p.id}
                              onClick={() => setPreviewItem(p)}
                              className={`flex cursor-pointer gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 ${
                                !p.disponivel ? 'opacity-55' : ''
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                                  {p.nome}
                                </p>
                                <p className="mt-1 line-clamp-2 text-xs text-zinc-500">
                                  {p.descricao}
                                </p>
                                <p className="mt-2 text-sm font-extrabold tabular-nums text-[#EA1D2C]">
                                  {formatBRL(hasPromo ? p.precoPromo! : p.preco)}
                                  {hasPromo && (
                                    <span className="ml-2 text-xs font-normal text-zinc-400 line-through">
                                      {formatBRL(p.preco)}
                                    </span>
                                  )}
                                </p>
                              </div>
                              <ResilientImage
                                src={p.fotoUrl}
                                alt={p.nome}
                                className="h-20 w-20 shrink-0 rounded-xl object-cover"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      <ProductOptionsModal
        product={previewItem}
        previewMode
        onClose={() => setPreviewItem(null)}
        onConfirm={() => setPreviewItem(null)}
      />
    </div>
  );
}
