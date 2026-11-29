import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md border border-[#9B2226]/30 bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-[#FBF9F5] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#E8C547]" aria-hidden="true" />
      <span>Offline Mode — Working locally with cached Saint Meinrad font.</span>
    </div>
  );
}
