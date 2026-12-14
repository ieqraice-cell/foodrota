import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, MapPin, Plus, Trash2 } from 'lucide-react';
import { addUserAddress, removeUserAddress, updateOwnProfile } from '@/src/lib/firestoreDb';
import { useAuthStore } from '@/src/stores/authStore';
import { Navbar } from '@/src/components/layout/Navbar';
import { Footer } from '@/src/components/layout/Footer';
import { useToast } from '@/src/components/ui/Toast';

export function ProfilePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user, addresses, updateUser, setAddresses, logout } = useAuthStore();

  const [nome, setNome] = useState(user?.nome || '');
  const [telefone, setTelefone] = useState(user?.telefone || '');

  const [apelido, setApelido] = useState('Casa');
  const [cep, setCep] = useState('');
  const [rua, setRua] = useState('');
  const [numero, setNumero] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidade, setCidade] = useState('');
  const [uf, setUf] = useState('SP');
  const [complemento, setComplemento] = useState('');

  useEffect(() => {
    if (user) {
      setNome(user.nome);
      setTelefone(user.telefone);
    }
  }, [user]);

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10]">
        <Navbar />
        <main className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="font-display text-xl font-bold">Entre para ver seu perfil</h1>
          <Link
            to="/entrar"
            className="mt-4 inline-block rounded-xl bg-[#EA1D2C] px-6 py-2.5 text-sm font-bold text-white"
          >
            Ir para Login
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const updated = await updateOwnProfile(user.id, { nome, telefone });
      updateUser(updated);
      showToast('Dados atualizados no Firebase!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar perfil.', 'error');
    }
  };

  const handleCepLookup = async () => {
    const clean = cep.replace(/\D/g, '');
    if (clean.length !== 8) return;
    try {
      const resp = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = (await resp.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (!data.erro) {
        if (data.logradouro) setRua(data.logradouro);
        if (data.bairro) setBairro(data.bairro);
        if (data.localidade) setCidade(data.localidade);
        if (data.uf) setUf(data.uf);
      }
    } catch {
      // ignore
    }
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const address = await addUserAddress(user.id, {
        apelido,
        cep,
        rua,
        numero,
        bairro,
        cidade,
        uf,
        complemento,
        padrao: addresses.length === 0,
      });
      setAddresses([...addresses, address]);
      setCep('');
      setRua('');
      setNumero('');
      setBairro('');
      setCidade('');
      setComplemento('');
      showToast('Endereço adicionado!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar endereço.', 'error');
    }
  };

  const handleRemoveAddress = async (id: string) => {
    try {
      await removeUserAddress(user.id, id);
      setAddresses(addresses.filter((a) => a.id !== id));
      showToast('Endereço removido.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao remover endereço.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10]">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
              Minha Conta
            </h1>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Perfil: {user.role} · {user.email}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {(user.role === 'admin' || user.role === 'lojista') && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-900"
              >
                <LayoutDashboard className="h-4 w-4" />
                Painel Gestor
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                void logout();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <LogOut className="h-4 w-4" />
              Sair
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 className="font-display text-lg font-bold">Dados Pessoais</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-500">Nome</label>
                <input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-500">Telefone</label>
                <input
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#c81623]"
              >
                Salvar Alterações
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="inline-flex items-center gap-1.5 font-display text-lg font-bold">
              <MapPin className="h-4 w-4 text-[#EA1D2C]" />
              Endereços Salvos
            </h2>

            <div className="mt-3 space-y-2">
              {addresses.length === 0 ? (
                <p className="text-xs text-zinc-500">Nenhum endereço salvo ainda.</p>
              ) : (
                addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-700"
                  >
                    <div>
                      <p className="font-bold">{addr.apelido}</p>
                      <p className="text-zinc-500">
                        {addr.rua}, {addr.numero} — {addr.bairro}, {addr.cidade}/{addr.uf}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveAddress(addr.id)}
                      aria-label="Remover endereço"
                      className="text-zinc-400 hover:text-[#EA1D2C]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddAddress} className="mt-4 space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <p className="text-xs font-bold uppercase text-zinc-500">Novo Endereço</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={apelido}
                  onChange={(e) => setApelido(e.target.value)}
                  placeholder="Apelido (Casa)"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <div className="flex gap-1">
                  <input
                    value={cep}
                    onChange={(e) => setCep(e.target.value)}
                    placeholder="CEP"
                    className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCepLookup()}
                    className="rounded-lg bg-zinc-200 px-2 text-xs font-bold dark:bg-zinc-700"
                  >
                    CEP
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  value={rua}
                  onChange={(e) => setRua(e.target.value)}
                  placeholder="Rua"
                  className="col-span-2 h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  required
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  placeholder="Número"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  value={bairro}
                  onChange={(e) => setBairro(e.target.value)}
                  placeholder="Bairro"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  required
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                  placeholder="Cidade"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  required
                  value={uf}
                  maxLength={2}
                  onChange={(e) => setUf(e.target.value)}
                  placeholder="UF"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs uppercase dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-900"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar Endereço
              </button>
            </form>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
