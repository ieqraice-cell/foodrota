import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, ExternalLink, Link2, MessageCircle } from 'lucide-react';
import type { Store } from '@/src/types/domain';
import { useToast } from '@/src/components/ui/Toast';

export function buildMenuOnlyUrl(slug: string): string {
  if (typeof window === 'undefined') return `/cardapio/${slug}`;
  return `${window.location.origin}/cardapio/${slug}`;
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const input = document.createElement('input');
    input.value = text;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    return ok;
  } catch {
    return false;
  }
}

interface ShareMenuLinkBarProps {
  stores: Store[];
  selectedStoreId?: string;
  onSelectStoreId?: (id: string) => void;
}

export function ShareMenuLinkBar({
  stores,
  selectedStoreId,
  onSelectStoreId,
}: ShareMenuLinkBarProps) {
  const { showToast } = useToast();
  const [internalStoreId, setInternalStoreId] = useState(stores[0]?.id || '');
  const [copied, setCopied] = useState(false);

  if (stores.length === 0) return null;

  const activeId = selectedStoreId || internalStoreId || stores[0].id;
  const activeStore = stores.find((s) => s.id === activeId) || stores[0];
  const fullUrl = buildMenuOnlyUrl(activeStore.slug);
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Confira o cardápio de ${activeStore.nome} e faça seu pedido pelo carrinho: ${fullUrl}`
  )}`;

  const handleCopy = async () => {
    const ok = await copyTextSafely(fullUrl);
    if (ok) {
      setCopied(true);
      showToast('Link do cardápio com carrinho copiado!', 'success');
      setTimeout(() => setCopied(false), 2200);
    } else {
      showToast('Selecione e copie o link exibido.', 'info');
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EA1D2C]/10 text-[#EA1D2C]">
          <Link2 className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Link para enviar aos clientes (Cardápio + Carrinho)
            </span>
            {stores.length > 1 && (
              <select
                aria-label="Selecionar loja para link do cardápio"
                value={activeStore.id}
                onChange={(e) => {
                  if (onSelectStoreId) onSelectStoreId(e.target.value);
                  else setInternalStoreId(e.target.value);
                }}
                className="h-7 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="mt-0.5 truncate font-mono text-xs text-zinc-700 dark:text-zinc-300">
            {fullUrl}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-bold text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copiado!' : 'Copiar Link'}
        </button>

        <a
          href={whatsappShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Enviar no WhatsApp
        </a>

        <Link
          to={`/cardapio/${activeStore.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-xs font-bold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Abrir Cardápio
        </Link>
      </div>
    </div>
  );
}
