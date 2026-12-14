import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Moon,
  Package,
  Search,
  ShoppingBag,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useAuthStore } from '@/src/stores/authStore';
import { useCartStore } from '@/src/stores/cartStore';
import { useThemeStore } from '@/src/stores/themeStore';
import { PWAInstallButton } from '@/src/components/pwa/PWAInstallButton';

interface NavbarProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
}

export function Navbar({ searchQuery, onSearchChange }: NavbarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const emailVerified = useAuthStore((s) => s.emailVerified);
  const items = useCartStore((s) => s.items);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const dark = useThemeStore((s) => s.dark);
  const toggleTheme = useThemeStore((s) => s.toggle);

  const [localSearch, setLocalSearch] = useState(searchQuery ?? '');
  const totalCount = items.reduce((acc, it) => acc + it.quantidade, 0);
  const canAccessAdmin = Boolean(
    user && emailVerified && (user.role === 'admin' || user.role === 'lojista')
  );

  const isHome = location.pathname === '/';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (onSearchChange && isHome) {
      onSearchChange(localSearch);
    } else {
      navigate(`/?busca=${encodeURIComponent(localSearch.trim())}`);
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EA1D2C] font-display text-lg font-extrabold text-white">
            R
          </div>
          <div className="leading-none">
            <span className="font-display text-lg font-extrabold tracking-tight text-zinc-900 dark:text-white">
              Rota<span className="text-[#EA1D2C]">Food</span>
            </span>
          </div>
        </Link>

        <form onSubmit={handleSubmit} className="hidden max-w-md flex-1 md:block">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={isHome && onSearchChange ? (searchQuery ?? localSearch) : localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                if (isHome && onSearchChange) onSearchChange(e.target.value);
              }}
              placeholder="Buscar lojas, pratos, pizzas, mercado..."
              aria-label="Buscar lojas e pratos"
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:bg-zinc-900"
            />
          </div>
        </form>

        <nav className="flex items-center gap-1.5 sm:gap-2">
          <PWAInstallButton />

          {canAccessAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-zinc-800 sm:text-sm dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>{user?.role === 'admin' ? 'Painel Admin' : 'Painel'}</span>
            </Link>
          )}

          <Link
            to="/pedidos"
            className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 sm:inline-flex dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Package className="h-4 w-4" />
            <span>Pedidos</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <Link
              to="/perfil"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-300 dark:border-zinc-700 dark:text-zinc-200"
            >
              <UserIcon className="h-4 w-4 text-[#EA1D2C]" />
              <span className="hidden max-w-[110px] truncate sm:inline">
                {user.nome.split(' ')[0]}
              </span>
            </Link>
          ) : (
            <Link
              to="/entrar"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-sm font-semibold text-zinc-800 transition-colors hover:border-[#EA1D2C] hover:text-[#EA1D2C] dark:border-zinc-700 dark:text-zinc-100"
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
              className="relative inline-flex items-center gap-2 rounded-xl bg-[#EA1D2C] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#c81623]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Sacola</span>
              {totalCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold tabular-nums text-[#EA1D2C]">
                  {totalCount}
                </span>
              )}
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
