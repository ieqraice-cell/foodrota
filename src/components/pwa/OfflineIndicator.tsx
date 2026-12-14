import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print sticky top-0 z-[80] flex items-center justify-center gap-2 bg-amber-600 px-4 py-2 text-xs font-semibold text-white"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Modo offline — exibindo conteúdo em cache. Reconecte para finalizar pedidos.</span>
    </div>
  );
}
