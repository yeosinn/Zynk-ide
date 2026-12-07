import { useEffect } from 'react';
import {
  Columns2,
  Copy,
  Edit3,
  FilePlus,
  FileSearch,
  FolderPlus,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';

export interface ContextMenuItem {
  id: string;
  label: string;
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  icon?: typeof FilePlus;
  onClick: () => void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}

export function ContextMenu({
  menu,
  onClose,
}: {
  menu: ContextMenuState | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!menu) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClick = () => onClose();
    window.addEventListener('keydown', handleKey);
    window.addEventListener('click', handleClick);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('click', handleClick);
    };
  }, [menu, onClose]);

  if (!menu || menu.items.length === 0) return null;

  const left = Math.min(menu.x, window.innerWidth - 235);
  const top = Math.min(menu.y, window.innerHeight - menu.items.length * 32 - 24);

  return (
    <div
      style={{
        left,
        top,
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-hairline)',
      }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-[100] min-w-[215px] rounded-md border p-1 shadow-2xl"
    >
      {menu.items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.id}>
            {item.dividerBefore && (
              <div
                className="my-1 border-t"
                style={{ borderColor: 'var(--border-hairline)' }}
              />
            )}
            <button
              disabled={item.disabled}
              onClick={() => {
                if (item.disabled) return;
                onClose();
                item.onClick();
              }}
              className={`flex w-full items-center justify-between gap-3 rounded px-2.5 py-1.5 text-left text-xs transition ${
                item.disabled
                  ? 'cursor-not-allowed opacity-40 text-[var(--text-muted)]'
                  : item.danger
                    ? 'text-red-400 hover:bg-red-500/15'
                    : 'text-[var(--text-primary)] hover:bg-indigo-500/15'
              }`}
            >
              <span className="flex items-center gap-2">
                {Icon && <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" />}
                {item.label}
              </span>
              {item.hint && (
                <span className="font-mono text-[10px] text-[var(--text-muted)]">{item.hint}</span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export const CONTEXT_ICONS = {
  FilePlus,
  FolderPlus,
  Columns2,
  Edit3,
  Trash2,
  Copy,
  FileSearch,
  Terminal,
  X,
};
