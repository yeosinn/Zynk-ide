import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useZynkStore } from '../core/store';

export function ToastStack() {
  const { toasts, dismissToast } = useZynkStore();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-1.5">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-all"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          {toast.tone === 'success' && (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" strokeWidth={1.75} />
          )}
          {toast.tone === 'error' && (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" strokeWidth={1.75} />
          )}
          {toast.tone === 'info' && (
            <Info className="h-3.5 w-3.5 shrink-0 text-indigo-400" strokeWidth={1.75} />
          )}
          <span>{toast.message}</span>
          <button
            onClick={() => dismissToast(toast.id)}
            className="ml-1 rounded p-0.5 opacity-60 transition hover:opacity-100"
            aria-label="Cerrar notificación"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
