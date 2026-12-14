import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  BarChart3,
  Check,
  ChefHat,
  Copy,
  ExternalLink,
  FolderKanban,
  LogOut,
  Moon,
  PackageCheck,
  Settings,
  ShieldAlert,
  Store,
  Sun,
  Users,
} from 'lucide-react';
import { db } from '@/src/lib/firebase';
import { useAuthStore } from '@/src/stores/authStore';
import { useThemeStore } from '@/src/stores/themeStore';
import { useToast } from '@/src/components/ui/Toast';
import { buildMenuOnlyUrl, copyTextSafely } from './ShareMenuLinkBar';

export function AdminLayout() {
  const navigate = useNavigate();
  const authReady = useAuthStore((s) => s.authReady);
  const user = useAuthStore((s) => s.user);
  const emailVerified = useAuthStore((s) => s.emailVerified);
  const logout = useAuthStore((s) => s.logout);
  const dark = useThemeStore((s) => s.dark);
  const toggleTheme = useThemeStore((s) => s.toggle);
  const { showToast } = useToast();
  const [publicStoreSlug, setPublicStoreSlug] = useState<string>('');
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);

  useEffect(() => {
    if (!user || !emailVerified || (user.role !== 'admin' && user.role !== 'lojista')) {
      setPublicStoreSlug('');
      return;
    }

    const q =
      user.role === 'admin'
        ? query(collection(db, 'stores'), limit(1))
        : query(collection(db, 'stores'), where('ownerId', '==', user.id), limit(1));

    const unsub = onSnapshot(q, (snap) => {
      const slug = snap.docs[0]?.data()?.slug;
      setPublicStoreSlug(typeof slug === 'string' ? slug : '');
    });
    return () => unsub();
  }, [user, emailVerified]);

  const publicStoreUrl = publicStoreSlug ? `/cardapio/${publicStoreSlug}` : '/';

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] dark:bg-[#0E0E10]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#EA1D2C] border-t-transparent" />
      </div>
    );
  }

  if (!user || !emailVerified || (user.role !== 'admin' && user.role !== 'lojista')) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] p-4 dark:bg-[#0E0E10]">
        <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-[#EA1D2C] dark:bg-red-950/50">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold text-zinc-900 dark:text-white">
            Acesso Restrito ao Painel
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            {user && !emailVerified
              ? 'Seu e-mail ainda não foi verificado. Confirme seu e-mail na página de login para liberar o acesso.'
              : user
                ? 'Sua conta atual é de Cliente. Entre com uma conta de Lojista ou Administrador para acessar o painel.'
                : 'Entre com sua conta de Administrador ou Lojista para acessar o painel.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to={publicStoreUrl}
              className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200"
            >
              Voltar ao Cardápio
            </Link>
            <Link
              to="/entrar"
              className="rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#c81623]"
            >
              {user && !emailVerified ? 'Confirmar E-mail' : 'Ir para Login'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { to: '/admin', label: 'Dashboard', icon: BarChart3, end: true, roles: ['admin', 'lojista'] },
    {
      to: '/admin/cardapio',
      label: 'Construtor de Cardápio',
      icon: ChefHat,
      end: false,
      roles: ['admin', 'lojista'],
    },
    { to: '/admin/pedidos', label: 'Pedidos ao Vivo', icon: PackageCheck, end: false, roles: ['admin', 'lojista'] },
    { to: '/admin/lojas', label: 'Lojas', icon: Store, end: false, roles: ['admin', 'lojista'] },
    { to: '/admin/categorias', label: 'Categorias', icon: FolderKanban, end: false, roles: ['admin'] },
    { to: '/admin/usuarios', label: 'Usuários', icon: Users, end: false, roles: ['admin'] },
    { to: '/admin/configuracoes', label: 'Relatórios & Config', icon: Settings, end: false, roles: ['admin'] },
  ].filter((item) => item.roles.includes(user.role));

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F7] md:flex-row dark:bg-[#0E0E10]">
      <aside className="no-print w-full shrink-0 border-b border-zinc-200 bg-white md:w-64 md:border-b-0 md:border-r dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-5 dark:border-zinc-800">
          <Link to="/admin" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EA1D2C] font-display text-base font-extrabold text-white">
              R
            </div>
            <span className="font-display text-base font-extrabold text-zinc-900 dark:text-white">
              RotaFood <span className="text-xs font-medium text-zinc-400">Gestor</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar tema"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex flex-col justify-between p-3 md:h-[calc(100vh-4rem)]">
          <nav className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#EA1D2C] text-white'
                        : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-4 hidden space-y-2 border-t border-zinc-200 pt-4 md:block dark:border-zinc-800">
            <div className="px-2">
              <p className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                {user.nome}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {user.role}
              </p>
            </div>
            {publicStoreSlug && (
              <Link
                to={publicStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Ver Loja Pública
              </Link>
            )}
            {publicStoreSlug && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextSafely(buildMenuOnlyUrl(publicStoreSlug));
                  if (ok) {
                    setCopiedPublicLink(true);
                    showToast('Link do cardápio com carrinho copiado!', 'success');
                    setTimeout(() => setCopiedPublicLink(false), 2200);
                  }
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {copiedPublicLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedPublicLink ? 'Link Copiado!' : 'Copiar Link p/ Clientes'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#EA1D2C] hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair da Conta
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
