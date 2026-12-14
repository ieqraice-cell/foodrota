import { Link } from 'react-router-dom';
import { useAuthStore } from '@/src/stores/authStore';

export function Footer() {
  const user = useAuthStore((s) => s.user);
  const emailVerified = useAuthStore((s) => s.emailVerified);
  const canAccessAdmin = Boolean(
    user && emailVerified && (user.role === 'admin' || user.role === 'lojista')
  );

  return (
    <footer className="no-print mt-16 border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <span className="font-display text-lg font-extrabold tracking-tight text-zinc-900 dark:text-white">
            Rota<span className="text-[#EA1D2C]">Food</span>
          </span>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Delivery de alimentos e mercadorias com acompanhamento em tempo real.
          </p>
        </div>

        <div className="flex flex-wrap gap-5 text-sm font-medium text-zinc-600 dark:text-zinc-400">
          <Link to="/" className="hover:text-[#EA1D2C]">
            Cardápio
          </Link>
          <Link to="/pedidos" className="hover:text-[#EA1D2C]">
            Meus Pedidos
          </Link>
          <Link to="/perfil" className="hover:text-[#EA1D2C]">
            Minha Conta
          </Link>
          {canAccessAdmin && (
            <Link to="/admin" className="font-semibold text-[#EA1D2C] hover:underline">
              Painel Admin
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
