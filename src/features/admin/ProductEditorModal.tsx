import { useState } from 'react';
import { FolderPlus, Image as ImageIcon, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { formatBRL, PRODUCT_TAG_META } from '@/src/lib/format';
import type { ProductOptionGroup, ProductTag, StoreCategory } from '@/src/types/domain';
import { ResilientImage } from '@/src/components/ui/ResilientImage';
import { ImageCropUpload } from './ImageCropUpload';
import { CURATED_FOOD_PHOTOS, OPTION_GROUP_PRESETS } from './menuPresets';

const ALL_TAGS: ProductTag[] = [
  'vegetariano',
  'vegano',
  'sem_gluten',
  'picante',
  'novo',
  'promocao',
];

interface ProductEditorModalProps {
  open: boolean;
  editingProductId: string | null;
  storeCategories: StoreCategory[];
  formNome: string;
  setFormNome: (val: string) => void;
  formDescricao: string;
  setFormDescricao: (val: string) => void;
  formFotoUrl: string;
  setFormFotoUrl: (val: string) => void;
  formPreco: string;
  setFormPreco: (val: string) => void;
  formPrecoPromo: string;
  setFormPrecoPromo: (val: string) => void;
  formCategoryId: string;
  setFormCategoryId: (val: string) => void;
  formDisponivel: boolean;
  setFormDisponivel: (val: boolean) => void;
  formTempoPreparo: string;
  setFormTempoPreparo: (val: string) => void;
  formTags: ProductTag[];
  setFormTags: React.Dispatch<React.SetStateAction<ProductTag[]>>;
  formOptionGroups: ProductOptionGroup[];
  setFormOptionGroups: React.Dispatch<React.SetStateAction<ProductOptionGroup[]>>;
  savingProduct: boolean;
  onQuickCreateCategory: (name: string) => Promise<string | null>;
  onClose: () => void;
  onSave: () => void;
}

export function ProductEditorModal({
  open,
  editingProductId,
  storeCategories,
  formNome,
  setFormNome,
  formDescricao,
  setFormDescricao,
  formFotoUrl,
  setFormFotoUrl,
  formPreco,
  setFormPreco,
  formPrecoPromo,
  setFormPrecoPromo,
  formCategoryId,
  setFormCategoryId,
  formDisponivel,
  setFormDisponivel,
  formTempoPreparo,
  setFormTempoPreparo,
  formTags,
  setFormTags,
  formOptionGroups,
  setFormOptionGroups,
  savingProduct,
  onQuickCreateCategory,
  onClose,
  onSave,
}: ProductEditorModalProps) {
  const [showGallery, setShowGallery] = useState(false);
  const [creatingCatInline, setCreatingCatInline] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [savingInlineCat, setSavingInlineCat] = useState(false);

  if (!open) return null;

  const parsedPrice = Number(formPreco.replace(',', '.'));
  const parsedPromo = formPrecoPromo.trim() ? Number(formPrecoPromo.replace(',', '.')) : NaN;
  const discountPercent =
    Number.isFinite(parsedPrice) &&
    parsedPrice > 0 &&
    Number.isFinite(parsedPromo) &&
    parsedPromo >= 0 &&
    parsedPromo < parsedPrice
      ? Math.round(((parsedPrice - parsedPromo) / parsedPrice) * 100)
      : 0;

  const addEmptyOptionGroup = () => {
    setFormOptionGroups((prev) => [
      ...prev,
      {
        id: `og-${Date.now()}`,
        nome: 'Adicionais Extras',
        obrigatorio: false,
        maxEscolhas: 2,
        itens: [{ id: `opt-${Date.now()}-1`, nome: 'Extra padrão', preco: 4.5 }],
      },
    ]);
  };

  const addOptionItem = (groupId: string) => {
    setFormOptionGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              itens: [
                ...g.itens,
                { id: `opt-${Date.now()}-${g.itens.length}`, nome: '', preco: 0 },
              ],
            }
          : g
      )
    );
  };

  const handleCreateInlineCat = async () => {
    if (!inlineCatName.trim() || savingInlineCat) return;
    setSavingInlineCat(true);
    try {
      const createdId = await onQuickCreateCategory(inlineCatName.trim());
      if (createdId) {
        setFormCategoryId(createdId);
        setInlineCatName('');
        setCreatingCatInline(false);
      }
    } finally {
      setSavingInlineCat(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
              {editingProductId ? 'Editar Item do Cardápio' : 'Adicionar Item ao Cardápio'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Configure foto, categoria, preço promocional e adicionais personalizados.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div className="space-y-3">
            <ImageCropUpload
              label="Foto do Produto"
              value={formFotoUrl}
              onChange={setFormFotoUrl}
              aspectRatio={1}
            />

            <div className="flex items-center justify-between border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Prefere usar uma foto pronta do catálogo?
              </span>
              <button
                type="button"
                onClick={() => setShowGallery((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EA1D2C] hover:underline whitespace-nowrap shrink-0"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {showGallery ? 'Ocultar galeria rápida' : 'Escolher da galeria pronta'}
              </button>
            </div>

            {showGallery && (
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-950">
                {CURATED_FOOD_PHOTOS.map((photo) => {
                  const selected = formFotoUrl === photo.url;
                  return (
                    <button
                      key={photo.url}
                      type="button"
                      onClick={() => setFormFotoUrl(photo.url)}
                      className={`group overflow-hidden rounded-lg border text-left transition-all ${
                        selected
                          ? 'border-[#EA1D2C] ring-2 ring-[#EA1D2C]/25'
                          : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                      }`}
                    >
                      <ResilientImage
                        src={photo.url}
                        alt={photo.label}
                        className="h-14 w-full object-cover"
                      />
                      <span className="block truncate bg-white px-1.5 py-1 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                        {photo.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Nome do produto
              </label>
              <input
                value={formNome}
                onChange={(e) => setFormNome(e.target.value)}
                placeholder="Ex.: Smash Triplo Artesanal"
                className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:focus:bg-zinc-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Descrição
              </label>
              <textarea
                rows={3}
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value)}
                placeholder="Ingredientes, peso e diferenciais do prato..."
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:focus:bg-zinc-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Preço (R$)
              </label>
              <input
                value={formPreco}
                onChange={(e) => setFormPreco(e.target.value)}
                placeholder="34.90"
                className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm tabular-nums focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Preço Promocional (opcional)
                </label>
                {discountPercent > 0 && (
                  <span className="text-[11px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    -{discountPercent}% ({formatBRL(parsedPrice - parsedPromo)} off)
                  </span>
                )}
              </div>
              <input
                value={formPrecoPromo}
                onChange={(e) => setFormPrecoPromo(e.target.value)}
                placeholder="29.90"
                className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm tabular-nums focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Categoria na Loja
                </label>
                <button
                  type="button"
                  onClick={() => setCreatingCatInline((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#EA1D2C] hover:underline"
                >
                  <FolderPlus className="h-3 w-3" />
                  {creatingCatInline ? 'Cancelar' : 'Nova categoria'}
                </button>
              </div>
              {creatingCatInline ? (
                <div className="mt-1 flex gap-1.5">
                  <input
                    value={inlineCatName}
                    onChange={(e) => setInlineCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleCreateInlineCat();
                      }
                    }}
                    placeholder="Ex.: Combos da Casa"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <button
                    type="button"
                    disabled={savingInlineCat || !inlineCatName.trim()}
                    onClick={() => void handleCreateInlineCat()}
                    className="h-10 rounded-xl bg-zinc-900 px-3 text-xs font-bold text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 whitespace-nowrap shrink-0"
                  >
                    {savingInlineCat ? '...' : 'Criar'}
                  </button>
                </div>
              ) : (
                <select
                  value={formCategoryId}
                  onChange={(e) => setFormCategoryId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                >
                  {storeCategories.length === 0 && (
                    <option value="">Sem categoria</option>
                  )}
                  {storeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome} {!c.ativo ? '(Pausada)' : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Preparo (min)
                </label>
                <input
                  type="number"
                  min={1}
                  value={formTempoPreparo}
                  onChange={(e) => setFormTempoPreparo(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm tabular-nums focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Disponibilidade
                </label>
                <select
                  value={formDisponivel ? '1' : '0'}
                  onChange={(e) => setFormDisponivel(e.target.value === '1')}
                  className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-bold focus:border-[#EA1D2C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <option value="1">Em estoque</option>
                  <option value="0">Esgotado</option>
                </select>
              </div>
            </div>
          </div>

          {/* Tags */}
          <div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Destaques e Restrições
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ALL_TAGS.map((tag) => {
                const active = formTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setFormTags((prev) =>
                        active ? prev.filter((t) => t !== tag) : [...prev, tag]
                      )
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {PRODUCT_TAG_META[tag].label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Option Groups Builder */}
          <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Adicionais & Opcionais
                </h3>
                <p className="text-xs text-zinc-500">
                  Monte grupos com 1 clique ou personalize regras obrigatórias e limites.
                </p>
              </div>
              <button
                type="button"
                onClick={addEmptyOptionGroup}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Grupo em Branco
              </button>
            </div>

            {/* 1-click option presets */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-b border-zinc-100 pb-3 dark:border-zinc-800">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 mr-1">
                <Sparkles className="h-3 w-3 text-[#EA1D2C]" />
                Modelos rápidos:
              </span>
              {OPTION_GROUP_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setFormOptionGroups((prev) => [...prev, preset.build()])
                  }
                  className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-[#EA1D2C] hover:text-[#EA1D2C] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              {formOptionGroups.length === 0 ? (
                <p className="py-2 text-center text-xs text-zinc-400">
                  Nenhum grupo de adicionais configurado. Use os modelos rápidos acima se este prato tiver complementos.
                </p>
              ) : (
                formOptionGroups.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/50"
                  >
                    <div className="grid gap-2 sm:grid-cols-12">
                      <input
                        value={group.nome}
                        onChange={(e) =>
                          setFormOptionGroups((prev) =>
                            prev.map((g) =>
                              g.id === group.id ? { ...g, nome: e.target.value } : g
                            )
                          )
                        }
                        placeholder="Nome do grupo (ex: Adicionais)"
                        className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold sm:col-span-5 dark:border-zinc-700 dark:bg-zinc-900"
                      />
                      <label className="flex items-center gap-1.5 text-xs font-semibold sm:col-span-3">
                        <input
                          type="checkbox"
                          checked={group.obrigatorio}
                          onChange={(e) =>
                            setFormOptionGroups((prev) =>
                              prev.map((g) =>
                                g.id === group.id ? { ...g, obrigatorio: e.target.checked } : g
                              )
                            )
                          }
                          className="accent-[#EA1D2C]"
                        />
                        Obrigatório
                      </label>
                      <div className="flex items-center gap-1.5 sm:col-span-3">
                        <span className="text-[11px] text-zinc-500">Máx:</span>
                        <input
                          type="number"
                          min={1}
                          value={group.maxEscolhas}
                          onChange={(e) =>
                            setFormOptionGroups((prev) =>
                              prev.map((g) =>
                                g.id === group.id
                                  ? { ...g, maxEscolhas: Math.max(1, Number(e.target.value) || 1) }
                                  : g
                              )
                            )
                          }
                          className="h-9 w-16 rounded-lg border border-zinc-200 bg-white px-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormOptionGroups((prev) => prev.filter((g) => g.id !== group.id))
                        }
                        aria-label={`Remover grupo ${group.nome}`}
                        className="flex items-center justify-end text-zinc-400 hover:text-[#EA1D2C] sm:col-span-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 space-y-2">
                      {group.itens.map((opt) => (
                        <div key={opt.id} className="flex items-center gap-2">
                          <input
                            value={opt.nome}
                            onChange={(e) =>
                              setFormOptionGroups((prev) =>
                                prev.map((g) =>
                                  g.id === group.id
                                    ? {
                                        ...g,
                                        itens: g.itens.map((it) =>
                                          it.id === opt.id ? { ...it, nome: e.target.value } : it
                                        ),
                                      }
                                    : g
                                )
                              )
                            }
                            placeholder="Nome do opcional (ex: Bacon)"
                            className="h-8 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                          />
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            value={opt.preco}
                            onChange={(e) =>
                              setFormOptionGroups((prev) =>
                                prev.map((g) =>
                                  g.id === group.id
                                    ? {
                                        ...g,
                                        itens: g.itens.map((it) =>
                                          it.id === opt.id
                                            ? { ...it, preco: Math.max(0, Number(e.target.value) || 0) }
                                            : it
                                        ),
                                      }
                                    : g
                                )
                              )
                            }
                            placeholder="Preço"
                            className="h-8 w-24 rounded-lg border border-zinc-200 bg-white px-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-900"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFormOptionGroups((prev) =>
                                prev.map((g) =>
                                  g.id === group.id
                                    ? { ...g, itens: g.itens.filter((it) => it.id !== opt.id) }
                                    : g
                                )
                              )
                            }
                            aria-label="Remover opção"
                            className="text-zinc-400 hover:text-[#EA1D2C]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => addOptionItem(group.id)}
                        className="text-xs font-bold text-[#EA1D2C] hover:underline"
                      >
                        + Adicionar opção
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-zinc-200 bg-zinc-50 px-6 py-4 dark:border-zinc-800 dark:bg-zinc-950">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-bold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={savingProduct}
            onClick={onSave}
            className="rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#c81623] disabled:bg-zinc-400 whitespace-nowrap shrink-0"
          >
            {savingProduct ? 'Salvando...' : 'Salvar Item'}
          </button>
        </div>
      </div>
    </div>
  );
}
