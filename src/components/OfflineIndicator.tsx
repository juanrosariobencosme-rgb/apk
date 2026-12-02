import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="sticky top-14 z-40 bg-warm-orange text-pure-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 shadow-sm">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Sin conexión — Mostrando datos guardados en tu dispositivo</span>
    </div>
  );
};
