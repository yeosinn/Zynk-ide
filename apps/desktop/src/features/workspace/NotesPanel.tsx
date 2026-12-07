import { useZynkStore } from '../../core/store';

export function NotesPanel() {
  const mission = useZynkStore((s) => s.getActiveMission());
  const notes = useZynkStore((s) => s.notesByMission[mission.id] ?? '');
  const saveMissionNote = useZynkStore((s) => s.saveMissionNote);

  return (
    <div className="flex h-full flex-col p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Notas personales
        </span>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">SQLite local</span>
      </div>
      <textarea
        value={notes}
        onChange={(e) => saveMissionNote(e.target.value)}
        placeholder="Apunta aquí qué aprendiste, atajos o errores frecuentes..."
        className="flex-1 resize-none rounded-md border p-2.5 text-xs leading-relaxed outline-none placeholder:text-[var(--text-muted)]"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      />
    </div>
  );
}
