import { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Save, Trash2 } from 'lucide-react';
import {
  fetchOrdersOnce,
  fetchPlatformSettingsInDb,
  savePlatformSettingsInDb,
} from '@/src/lib/firestoreDb';
import { useAuthStore } from '@/src/stores/authStore';
import type { PlatformSettings, PromoBanner } from '@/src/types/domain';
import { useToast } from '@/src/components/ui/Toast';
import { ImageCropUpload } from './ImageCropUpload';

export function SettingsAdminPage() {
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    const res = await fetchPlatformSettingsInDb();
    setSettings(res);
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const saved = await savePlatformSettingsInDb(settings);
      setSettings(saved);
      showToast('Configurações e banners atualizados!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar configurações.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = async () => {
    if (!user) return;
    try {
      const orders = await fetchOrdersOnce(user);
      const headers = ['Codigo', 'Data', 'Loja', 'Cliente', 'Status', 'Pagamento', 'Subtotal', 'TaxaEntrega', 'Total'];
      const rows = orders.map((o) =>
        [
          o.codigo,
          o.createdAt,
          `"${o.storeName.replace(/"/g, '""')}"`,
          `"${o.clienteNome.replace(/"/g, '""')}"`,
          o.status,
          o.formaPagamento,
          o.subtotal.toFixed(2),
          o.taxaEntrega.toFixed(2),
          o.total.toFixed(2),
        ].join(',')
      );
      const csv = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rotafood-vendas-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Relatório CSV exportado!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao exportar CSV.', 'error');
    }
  };

  const addBanner = () => {
    if (!settings) return;
    const next: PromoBanner = {
      id: `ban-${Date.now()}`,
      titulo: 'Nova Oferta Especial',
      subtitulo: 'Aproveite descontos exclusivos hoje.',
      badge: 'Promoção',
      ctaTexto: 'Ver Agora',
      ctaLink: '/',
      imagemUrl: '/src/assets/images/hero_smash_burger_1795729144202.jpg',
      corFundo: '#18181B',
      ativo: true,
      ordem: settings.banners.length + 1,
    };
    setSettings({ ...settings, banners: [...settings.banners, next] });
  };

  if (!settings) {
    return <div className="h-48 animate-pulse rounded-2xl bg-white dark:bg-zinc-900" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
            Relatórios & Configurações Gerais
          </h1>
          <p className="text-sm text-zinc-500">
            Exporte relatórios de vendas em CSV e gerencie os banners promocionais da home.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
        >
          <Download className="h-4 w-4" />
          Exportar CSV de Vendas
        </button>
      </div>

      {/* Banners Manager */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold">Banners Promocionais da Home</h2>
          <button
            type="button"
            onClick={addBanner}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-bold hover:border-[#EA1D2C] hover:text-[#EA1D2C] dark:border-zinc-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Banner
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {settings.banners.map((ban) => (
            <div
              key={ban.id}
              className="space-y-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-700"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={ban.ativo}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        banners: settings.banners.map((b) =>
                          b.id === ban.id ? { ...b, ativo: e.target.checked } : b
                        ),
                      })
                    }
                    className="accent-[#EA1D2C]"
                  />
                  Banner Ativo
                </label>

                <button
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      banners: settings.banners.filter((b) => b.id !== ban.id),
                    })
                  }
                  className="text-zinc-400 hover:text-[#EA1D2C]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={ban.titulo}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      banners: settings.banners.map((b) =>
                        b.id === ban.id ? { ...b, titulo: e.target.value } : b
                      ),
                    })
                  }
                  placeholder="Título"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  value={ban.badge}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      banners: settings.banners.map((b) =>
                        b.id === ban.id ? { ...b, badge: e.target.value } : b
                      ),
                    })
                  }
                  placeholder="Selo (ex: Entrega Grátis)"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  value={ban.subtitulo}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      banners: settings.banners.map((b) =>
                        b.id === ban.id ? { ...b, subtitulo: e.target.value } : b
                      ),
                    })
                  }
                  placeholder="Subtítulo"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  value={ban.ctaTexto}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      banners: settings.banners.map((b) =>
                        b.id === ban.id ? { ...b, ctaTexto: e.target.value } : b
                      ),
                    })
                  }
                  placeholder="Texto do botão"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  value={ban.ctaLink}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      banners: settings.banners.map((b) =>
                        b.id === ban.id ? { ...b, ctaLink: e.target.value } : b
                      ),
                    })
                  }
                  placeholder="Link (ex: /loja/chapa-nobre-burgers)"
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>

              <ImageCropUpload
                label="Imagem do Banner"
                value={ban.imagemUrl}
                aspectRatio={16 / 9}
                onChange={(url) =>
                  setSettings({
                    ...settings,
                    banners: settings.banners.map((b) =>
                      b.id === ban.id ? { ...b, imagemUrl: url } : b
                    ),
                  })
                }
              />
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#EA1D2C] px-6 py-3 text-sm font-bold text-white hover:bg-[#c81623] disabled:bg-zinc-400"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar Configurações'}
        </button>
      </div>
    </div>
  );
}
