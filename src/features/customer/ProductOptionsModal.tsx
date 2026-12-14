import { useEffect, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { formatBRL, PRODUCT_TAG_META } from '@/src/lib/format';
import type { Product, ProductOptionGroup, SelectedOrderOption } from '@/src/types/domain';
import { ResilientImage } from '@/src/components/ui/ResilientImage';

interface ProductOptionsModalProps {
  product: Product | null;
  storeClosed?: boolean;
  previewMode?: boolean;
  onClose: () => void;
  onConfirm: (
    product: Product,
    quantidade: number,
    opcionais: SelectedOrderOption[],
    observacao: string
  ) => void;
}

export function ProductOptionsModal({
  product,
  storeClosed = false,
  previewMode = false,
  onClose,
  onConfirm,
}: ProductOptionsModalProps) {
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>({});
  const [quantidade, setQuantidade] = useState(1);
  const [observacao, setObservacao] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!product) return;
    const defaults: Record<string, string[]> = {};
    product.optionGroups.forEach((group) => {
      defaults[group.id] = [];
    });
    setSelectedByGroup(defaults);
    setQuantidade(1);
    setObservacao('');
    setError('');
  }, [product]);

  if (!product) return null;

  const activePrice =
    typeof product.precoPromo === 'number' &&
    product.precoPromo >= 0 &&
    product.precoPromo < product.preco
      ? product.precoPromo
      : product.preco;

  const toggleOption = (group: ProductOptionGroup, itemId: string) => {
    setError('');
    setSelectedByGroup((prev) => {
      const current = prev[group.id] || [];
      if (group.maxEscolhas === 1) {
        return { ...prev, [group.id]: [itemId] };
      }
      if (current.includes(itemId)) {
        return { ...prev, [group.id]: current.filter((id) => id !== itemId) };
      }
      if (current.length >= group.maxEscolhas) {
        setError(`Escolha no máximo ${group.maxEscolhas} opções em "${group.nome}".`);
        return prev;
      }
      return { ...prev, [group.id]: [...current, itemId] };
    });
  };

  const selectedOptions: SelectedOrderOption[] = [];
  for (const group of product.optionGroups) {
    const pickedIds = selectedByGroup[group.id] || [];
    for (const opt of group.itens) {
      if (pickedIds.includes(opt.id)) {
        selectedOptions.push({
          groupId: group.id,
          groupName: group.nome,
          itemId: opt.id,
          nome: opt.nome,
          preco: opt.preco,
        });
      }
    }
  }

  const optionsSum = selectedOptions.reduce((acc, o) => acc + o.preco, 0);
  const totalItem = (activePrice + optionsSum) * quantidade;

  const handleConfirm = () => {
    if (previewMode) {
      onClose();
      return;
    }
    for (const group of product.optionGroups) {
      const picked = selectedByGroup[group.id] || [];
      if (group.obrigatorio && picked.length === 0) {
        setError(`Selecione pelo menos 1 opção obrigatória em "${group.nome}".`);
        return;
      }
    }
    onConfirm(product, quantidade, selectedOptions, observacao);
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="relative h-52 shrink-0 bg-zinc-100 dark:bg-zinc-800">
          <ResilientImage
            src={product.fotoUrl}
            alt={product.nome}
            className="h-full w-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do item"
            className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-zinc-800 shadow hover:bg-white dark:bg-zinc-900/90 dark:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-white">
              {product.nome}
            </h2>
            <div className="text-right">
              {product.precoPromo && product.precoPromo < product.preco && (
                <div className="text-xs text-zinc-400 line-through tabular-nums">
                  {formatBRL(product.preco)}
                </div>
              )}
              <div className="text-base font-extrabold tabular-nums text-[#EA1D2C]">
                {formatBRL(activePrice)}
              </div>
            </div>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {product.descricao}
          </p>

          {product.tags.length > 0 && (
            <p className="mt-2.5 text-xs font-semibold">
              {product.tags.map((t, idx) => (
                <span key={t} className={PRODUCT_TAG_META[t]?.colorClass || ''}>
                  {idx > 0 ? ' · ' : ''}
                  {PRODUCT_TAG_META[t]?.label || t}
                </span>
              ))}
            </p>
          )}

          {product.optionGroups.length > 0 && (
            <div className="mt-5 space-y-5">
              {product.optionGroups.map((group) => {
                const picked = selectedByGroup[group.id] || [];
                return (
                  <div
                    key={group.id}
                    className="rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                          {group.nome}
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {group.maxEscolhas === 1
                            ? 'Escolha 1 opção'
                            : `Escolha até ${group.maxEscolhas} opções`}
                        </p>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                          group.obrigatorio
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {group.obrigatorio ? 'Obrigatório' : 'Opcional'}
                      </span>
                    </div>

                    <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                      {group.itens.map((opt) => {
                        const checked = picked.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => toggleOption(group, opt.id)}
                            className="flex w-full items-center justify-between py-2.5 text-left text-sm transition-colors hover:text-[#EA1D2C]"
                          >
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">
                              {opt.nome}
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="text-xs font-semibold tabular-nums text-zinc-500 dark:text-zinc-400">
                                {opt.preco > 0 ? `+ ${formatBRL(opt.preco)}` : 'Incluso'}
                              </span>
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                                  checked
                                    ? 'border-[#EA1D2C] bg-[#EA1D2C] text-white'
                                    : 'border-zinc-300 dark:border-zinc-600'
                                }`}
                              >
                                {checked && <Check className="h-3.5 w-3.5" />}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-5">
            <label
              htmlFor="item-obs"
              className="block text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-400"
            >
              Alguma observação?
            </label>
            <textarea
              id="item-obs"
              rows={2}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex.: tirar cebola, molho à parte..."
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          {error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-[#EA1D2C] dark:bg-red-950/50">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-zinc-200 bg-zinc-50 px-5 py-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="inline-flex items-center gap-3 rounded-xl border border-zinc-200 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setQuantidade((q) => Math.max(1, q - 1))}
              aria-label="Diminuir quantidade"
              className="rounded-lg p-1 text-zinc-600 hover:text-[#EA1D2C] dark:text-zinc-300"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-6 text-center text-sm font-bold tabular-nums">
              {quantidade}
            </span>
            <button
              type="button"
              onClick={() => setQuantidade((q) => q + 1)}
              aria-label="Aumentar quantidade"
              className="rounded-lg p-1 text-zinc-600 hover:text-[#EA1D2C] dark:text-zinc-300"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={!product.disponivel || storeClosed}
            onClick={handleConfirm}
            className="flex-1 rounded-xl bg-[#EA1D2C] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#c81623] disabled:cursor-not-allowed disabled:bg-zinc-400"
          >
            {previewMode
              ? 'Fechar Pré-visualização'
              : !product.disponivel
              ? 'Item Esgotado'
              : storeClosed
              ? 'Loja Fechada'
              : `Adicionar · ${formatBRL(totalItem)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
