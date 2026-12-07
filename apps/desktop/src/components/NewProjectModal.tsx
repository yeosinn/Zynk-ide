import { useState } from 'react';
import { Bot, Globe, Terminal, X } from 'lucide-react';
import { useZynkStore } from '../core/store';

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
}

const TEMPLATES = [
  { id: 'cli-tool', name: 'Script CLI Node', desc: 'Automatización local de archivos y consola', icon: Terminal },
  { id: 'http-api', name: 'Mini API HTTP', desc: 'Servidor REST nativo en localhost:4100', icon: Globe },
  { id: 'discord-bot', name: 'Bot Discord Local', desc: 'Router de comandos y plantilla discord.js', icon: Bot },
];

export function NewProjectModal({ open, onClose }: NewProjectModalProps) {
  const createTemplateProject = useZynkStore((s) => s.createTemplateProject);
  const [name, setName] = useState('mi-proyecto');
  const [templateId, setTemplateId] = useState('cli-tool');

  if (!open) return null;

  const handleCreate = async () => {
    await createTemplateProject(name, templateId);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border p-5"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Nuevo proyecto desde plantilla
          </h2>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="text-[var(--text-secondary)]">Nombre de la carpeta</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          <div className="space-y-2">
            <label className="text-[var(--text-secondary)]">Plantilla</label>
            {TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              const active = templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  onClick={() => setTemplateId(tpl.id)}
                  className={`flex w-full items-center gap-3 rounded-md border p-2.5 text-left transition ${
                    active ? 'border-indigo-500/60 bg-indigo-500/10' : 'border-[var(--border-hairline)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-indigo-400" />
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{tpl.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{tpl.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-md border px-3 py-1.5 text-xs text-[var(--text-secondary)]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Cancelar
          </button>
          <button
            onClick={() => void handleCreate()}
            className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            Elegir ubicación y crear
          </button>
        </div>
      </div>
    </div>
  );
}
