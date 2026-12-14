import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '@/src/lib/firebase';
import { useAuthStore } from '@/src/stores/authStore';
import { Navbar } from '@/src/components/layout/Navbar';
import { Footer } from '@/src/components/layout/Footer';
import { useToast } from '@/src/components/ui/Toast';

export function AuthPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);
  const emailVerified = useAuthStore((s) => s.emailVerified);
  const authReady = useAuthStore((s) => s.authReady);
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const loginWithEmail = useAuthStore((s) => s.loginWithEmail);
  const registerWithEmail = useAuthStore((s) => s.registerWithEmail);
  const resendVerificationEmail = useAuthStore((s) => s.resendVerificationEmail);
  const refreshVerificationStatus = useAuthStore((s) => s.refreshVerificationStatus);
  const sendPasswordReset = useAuthStore((s) => s.sendPasswordReset);
  const logout = useAuthStore((s) => s.logout);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);

  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const loggedUser = await loginWithGoogle();
      showToast(`Bem-vindo, ${loggedUser.nome.split(' ')[0]}!`, 'success');
      navigate(loggedUser.role === 'cliente' ? '/' : '/admin');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Não foi possível entrar com o Google.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      showToast('Preencha e-mail e senha.', 'error');
      return;
    }
    setLoading(true);
    setEmailProviderDisabled(false);
    try {
      if (mode === 'login') {
        const res = await loginWithEmail(email, password);
        if (!res.emailVerified) {
          showToast('Verifique seu e-mail para liberar o acesso completo.', 'info');
          return;
        }
        showToast(`Bem-vindo, ${res.user.nome.split(' ')[0]}!`, 'success');
        navigate(res.user.role === 'cliente' ? '/' : '/admin');
      } else {
        if (!nome.trim()) {
          showToast('Informe seu nome para concluir o cadastro.', 'error');
          setLoading(false);
          return;
        }
        await registerWithEmail(nome, email, password);
        showToast('Conta criada! Enviamos um link de confirmação para o seu e-mail.', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao autenticar.';
      if (msg.includes('Firebase Console')) {
        setEmailProviderDisabled(true);
      }
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      showToast('Digite seu e-mail acima para receber o link de redefinição de senha.', 'info');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordReset(email);
      showToast('Link de redefinição de senha enviado para o seu e-mail.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao enviar redefinição.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setLoading(true);
    try {
      await resendVerificationEmail();
      showToast('E-mail de confirmação reenviado! Confira sua caixa de entrada.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao reenviar confirmação.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshVerification = async () => {
    setLoading(true);
    try {
      const res = await refreshVerificationStatus();
      if (res.emailVerified && res.user) {
        showToast('E-mail confirmado com sucesso!', 'success');
        navigate(res.user.role === 'cliente' ? '/' : '/admin');
      } else {
        showToast('O e-mail ainda consta como não verificado. Clique no link enviado.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar status.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10]">
      <Navbar />

      <main className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-zinc-200 bg-white p-7 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          {!authReady ? (
            <div className="flex flex-col items-center py-8 text-zinc-500">
              <Loader2 className="h-6 w-6 animate-spin text-[#EA1D2C]" />
              <p className="mt-3 text-xs font-semibold">Conectando ao Firebase...</p>
            </div>
          ) : user && !emailVerified ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60">
                <MailCheck className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-xl font-extrabold text-zinc-900 dark:text-white">
                  Confirme seu e-mail
                </h1>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                  Enviamos um link de confirmação para <strong>{user.email}</strong>. Abra o e-mail, clique no link e depois atualize abaixo.
                </p>
              </div>

              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleRefreshVerification()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EA1D2C] py-3 text-sm font-bold text-white hover:bg-[#c81623] disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                  Já confirmei, liberar acesso
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleResendVerification()}
                  className="inline-flex items-center justify-center rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200"
                >
                  Reenviar e-mail de confirmação
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-[#EA1D2C] hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair da Conta
                </button>
              </div>
            </div>
          ) : user ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-xl font-extrabold text-zinc-900 dark:text-white">
                  {user.nome}
                </h1>
                <p className="mt-1 text-xs text-zinc-500">{user.email}</p>
                <span className="mt-2 inline-block rounded-md bg-zinc-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  Perfil: {user.role}
                </span>
              </div>

              <div className="flex flex-col gap-2.5 pt-2">
                {(user.role === 'admin' || user.role === 'lojista') && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EA1D2C] py-3 text-sm font-bold text-white hover:bg-[#c81623]"
                  >
                    <Store className="h-4 w-4" />
                    Abrir Painel Administrativo
                  </Link>
                )}
                <Link
                  to="/"
                  className="inline-flex items-center justify-center rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                >
                  Ir para o Cardápio
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-[#EA1D2C] hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair da Conta
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EA1D2C]/10 text-[#EA1D2C]">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h1 className="mt-4 font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
                  {mode === 'login' ? 'Entrar no RotaFood' : 'Criar Conta'}
                </h1>
                <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
                  Acesse com e-mail e senha ou use sua conta Google.
                </p>
              </div>

              <div className="grid grid-cols-2 rounded-xl bg-zinc-100 p-1 text-xs font-bold dark:bg-zinc-800">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`rounded-lg py-2 transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-white'
                      : 'text-zinc-500'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className={`rounded-lg py-2 transition-colors ${
                    mode === 'register'
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-white'
                      : 'text-zinc-500'
                  }`}
                >
                  Criar Conta
                </button>
              </div>

              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                      Nome completo
                    </label>
                    <input
                      type="text"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      placeholder="Seu nome"
                      required
                      className="mt-1 h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none focus:border-[#EA1D2C] dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    required
                    autoComplete="email"
                    className="mt-1 h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none focus:border-[#EA1D2C] dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                      Senha
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => void handlePasswordReset()}
                        className="text-[11px] font-semibold text-[#EA1D2C] hover:underline"
                      >
                        Esqueci a senha
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      required
                      minLength={6}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      className="h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-3 pr-10 text-sm outline-none focus:border-[#EA1D2C] dark:border-zinc-700 dark:bg-zinc-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#EA1D2C] text-sm font-bold text-white transition-colors hover:bg-[#c81623] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === 'login' ? 'Entrar com E-mail' : 'Cadastrar com E-mail'}
                </button>
              </form>

              {emailProviderDisabled && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="space-y-2">
                      <p className="font-bold">
                        Ative &ldquo;E-mail/senha&rdquo; no Firebase Console para liberar este login:
                      </p>
                      <ol className="list-decimal space-y-1 pl-4">
                        <li>Abra os provedores de autenticação no link abaixo.</li>
                        <li>Clique em <strong>Adicionar novo provedor</strong> → <strong>E-mail/senha</strong>.</li>
                        <li>Ative a chave e clique em <strong>Salvar</strong>.</li>
                      </ol>
                      <a
                        href={firebaseProvidersUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-1.5 font-bold text-white hover:bg-amber-800 dark:bg-amber-500 dark:text-zinc-950"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir Firebase Authentication
                      </a>
                    </div>
                  </div>
                </div>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
                <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  ou
                </span>
                <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleLogin()}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-3 text-sm font-bold text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#EA1D2C]" />
                ) : (
                  <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                Continuar com Google
              </button>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <p className="font-bold text-zinc-800 dark:text-zinc-200">
                  Acesso ao Painel do Lojista
                </p>
                <p className="mt-1">
                  Administradores e lojistas autorizados são redirecionados automaticamente para o painel de gestão após o login.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
