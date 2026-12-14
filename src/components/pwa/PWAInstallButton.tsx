import { Download } from 'lucide-react';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';

export function PWAInstallButton() {
  const { canInstall, installApp } = usePWAInstall();
  if (!canInstall) return null;

  return (
    <button
      type="button"
      onClick={() => void installApp()}
      className="hidden items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-[#EA1D2C] hover:text-[#EA1D2C] sm:inline-flex dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
      title="Instalar RotaFood no seu dispositivo"
    >
      <Download className="h-3.5 w-3.5" />
      Instalar App
    </button>
  );
}
