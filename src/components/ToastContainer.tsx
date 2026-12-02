import React from 'react';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { ToastNotification } from '../types';

interface ToastContainerProps {
  toasts: ToastNotification[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-16 inset-x-0 mx-auto max-w-md px-4 z-50 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl bg-primary text-pure-white shadow-lg border border-leaf-green/30 transition-all duration-200"
        >
          {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-secondary-container shrink-0" />}
          {toast.type === 'info' && <Info className="w-5 h-5 text-light-green shrink-0" />}
          {toast.type === 'warning' && <AlertTriangle className="w-5 h-5 text-warm-orange shrink-0" />}
          <p className="text-sm font-medium flex-1">{toast.message}</p>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="p-1 rounded-lg hover:bg-pure-white/10 text-pure-white/80 hover:text-pure-white transition-colors"
            aria-label="Cerrar notificación"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
