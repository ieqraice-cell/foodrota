import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  createGlobalCategoryInDb,
  deleteGlobalCategoryInDb,
  fetchAllGlobalCategories,
  updateGlobalCategoryInDb,
} from '@/src/lib/firestoreDb';
import type { Category } from '@/src/types/domain';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from '@/src/components/ui/CategoryIcon';
import { useToast } from '@/src/components/ui/Toast';

export function CategoriesAdminPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('utensils');

  const loadCategories = useCallback(async () => {
    const list = await fetchAllGlobalCategories();
    setCategories(list);
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const handleCreate = async () => {
    if (!nome.trim()) return;
    try {
      const nextOrdem =
        categories.reduce((max, c) => Math.max(max, c.ordem), 0) + 1;
      const created = await createGlobalCategoryInDb(nome.trim(), icone, nextOrdem);
      setCategories((prev) => [...prev, created]);
      setNome('');
      showToast('Categoria criada!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar categoria.', 'error');
    }
  };

  const handleToggle = async (cat: Category) => {
    try {
      const updated = await updateGlobalCategoryInDb(cat.id, { ativo: !cat.ativo });
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? updated : c)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar.', 'error');
    }
  };

  const handleOrderChange = async (cat: Category, ordem: number) => {
    const updated = await updateGlobalCategoryInDb(cat.id, { ordem });
    setCategories((prev) =>
      prev.map((c) => (c.id === cat.id ? updated : c)).sort((a, b) => a.ordem - b.ordem)
    );
  };

  const handleDelete = async (id: string) => {
    await deleteGlobalCategoryInDb(id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
    showToast('Categoria removida.', 'info');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
          Categorias Globais
        </h1>
        <p className="text-sm text-zinc-500">
          Gerencie ícones, ordem de exibição e status das categorias do marketplace.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Nome da nova categoria..."
          className="h-10 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800"
        />
        <select
          value={icone}
          onChange={(e) => setIcone(e.target.value)}
          aria-label="Ícone da categoria"
          className="h-10 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800"
        >
          {CATEGORY_ICON_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void handleCreate()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#EA1D2C] px-4 text-xs font-bold text-white"
        >
          <Plus className="h-4 w-4" />
          Adicionar Categoria
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
            <tr>
              <th className="px-4 py-3">Ícone</th>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Ordem</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Excluir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {categories.map((cat) => (
              <tr key={cat.id}>
                <td className="px-4 py-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                    <CategoryIcon name={cat.icone} className="h-4 w-4" />
                  </div>
                </td>
                <td className="px-4 py-3 font-semibold">{cat.nome}</td>
                <td className="px-4 py-3">
                  <input
                    type="number"
                    min={1}
                    value={cat.ordem}
                    onChange={(e) => void handleOrderChange(cat, Number(e.target.value) || 1)}
                    className="h-8 w-16 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void handleToggle(cat)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      cat.ativo
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'
                    }`}
                  >
                    {cat.ativo ? 'Ativa' : 'Inativa'}
                  </button>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => void handleDelete(cat.id)}
                    aria-label={`Remover ${cat.nome}`}
                    className="rounded-lg p-1.5 text-zinc-400 hover:text-[#EA1D2C]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
