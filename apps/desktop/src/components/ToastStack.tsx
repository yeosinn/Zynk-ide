import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useZynkStore } from '../core/store';

export function ToastStack() {
  const toasts = useZynkStore((s) => s.toasts);
  const dismissToast = useZynkStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-9 right-4 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.tone === 'success';
        const isError = toast.tone === 'error';

        return (
          <div
            key={toast.id}
            className="pointer-events-auto relative overflow-hidden rounded-lg px-3.5 py-2.5 text-xs shadow-2xl border backdrop-blur-md flex items-start gap-2.5 transition-all"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: isError
                ? 'rgba(239, 68, 68, 0.55)'
                : isSuccess
                  ? 'rgba(16, 185, 129, 0.55)'
                  : 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <span
              className="mt-0.5 shrink-0"
              style={{
                color: isError
                  ? '#f87171'
                  : isSuccess
                    ? '#34d399'
                    : 'var(--accent)',
              }}
            >
              {isError ? (
                <AlertCircle className="w-4 h-4" />
              ) : isSuccess ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Info className="w-4 h-4" />
              )}
            </span>
            <span className="flex-1 leading-relaxed break-words select-text">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="p-0.5 rounded opacity-60 hover:opacity-100 shrink-0"
              title="Cerrar notificación"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <span
              className="absolute left-0 bottom-0 h-[2px] w-full opacity-80"
              style={{
                backgroundColor: isError
                  ? '#ef4444'
                  : isSuccess
                    ? '#10b981'
                    : 'var(--accent)',
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
