import { useCallback, useEffect, useState } from 'react';
import { fetchAllUsersInDb, updateUserAdminInDb } from '@/src/lib/firestoreDb';
import { formatDateTime } from '@/src/lib/format';
import type { User, UserRole } from '@/src/types/domain';
import { useToast } from '@/src/components/ui/Toast';

export function UsersAdminPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);

  const loadUsers = useCallback(async () => {
    const list = await fetchAllUsersInDb();
    setUsers(list);
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const updateUser = async (u: User, patch: { role?: UserRole; bloqueado?: boolean }) => {
    try {
      const updated = await updateUserAdminInDb(u.id, u.email, patch);
      setUsers((prev) => prev.map((row) => (row.id === u.id ? updated : row)));
      showToast('Usuário atualizado.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar usuário.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
          Gestão de Usuários
        </h1>
        <p className="text-sm text-zinc-500">
          Edite permissões de acesso (admin, lojista, cliente) ou bloqueie contas.
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">E-mail / Telefone</th>
              <th className="px-4 py-3">Permissão</th>
              <th className="px-4 py-3">Cadastro</th>
              <th className="px-4 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-semibold">{u.nome}</td>
                <td className="px-4 py-3 text-xs text-zinc-500">
                  <p>{u.email}</p>
                  <p>{u.telefone}</p>
                </td>
                <td className="px-4 py-3">
                  <select
                    aria-label={`Permissão de ${u.nome}`}
                    value={u.role}
                    onChange={(e) => void updateUser(u, { role: e.target.value as UserRole })}
                    className="h-8 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-bold dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    <option value="cliente">Cliente</option>
                    <option value="lojista">Lojista</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td className="px-4 py-3 text-xs text-zinc-500">
                  {formatDateTime(u.createdAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => void updateUser(u, { bloqueado: !u.bloqueado })}
                    className={`rounded-lg px-3 py-1 text-xs font-bold ${
                      u.bloqueado
                        ? 'bg-red-50 text-[#EA1D2C] dark:bg-red-950/50'
                        : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {u.bloqueado ? 'Bloqueado' : 'Ativo'}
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
