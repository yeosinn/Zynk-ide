import { useState } from 'react';
import { ArrowRight, Bug, Check, Code2, Flame, FolderOpen, Plus, ShieldAlert } from 'lucide-react';
import { INITIAL_MISSIONS, INITIAL_TRACKS, useZynkStore } from '../../core/store';
import { NewProjectModal } from '../../components/NewProjectModal';

export function HomeView() {
  const { completedMissionIds, xp, currentStreak, openMission, openLocalFolder } = useZynkStore();
  const [selectedTrackId, setSelectedTrackId] = useState<string>('all');
  const [newProjectOpen, setNewProjectOpen] = useState(false);

  const nextMission =
    INITIAL_MISSIONS.find((m) => !completedMissionIds.includes(m.id)) ?? INITIAL_MISSIONS[0];

  const visibleMissions =
    selectedTrackId === 'all'
      ? INITIAL_MISSIONS
      : INITIAL_MISSIONS.filter((m) => m.trackId === selectedTrackId);

  return (
    <>
      <div className="h-full overflow-y-auto px-8 py-9">
        <div className="mx-auto max-w-3xl space-y-9">
          {/* Clean Typographic Intro */}
          <section className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                  ZynkIDE
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  Entorno minimalista local-first para programar, visualizar flujos y aprender con retos reales.
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] text-[var(--text-secondary)]">
                <span className="flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  {currentStreak}d
                </span>
                <span>{xp} XP</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={() => openMission(nextMission.id)}
                className="flex items-center gap-2 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-500"
              >
                <span>Continuar: {nextMission.title}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={() => void openLocalFolder()}
                className="flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs text-[var(--text-secondary)] transition hover:border-indigo-500/40 hover:text-[var(--text-primary)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Abrir carpeta</span>
                <kbd className="ml-1 font-mono text-[10px] text-[var(--text-muted)]">Ctrl+O</kbd>
              </button>

              <button
                onClick={() => setNewProjectOpen(true)}
                className="flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs text-[var(--text-secondary)] transition hover:border-indigo-500/40 hover:text-[var(--text-primary)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Plantilla</span>
              </button>
            </div>
          </section>

          {/* Hairline Learning Tracks */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <span>Rutas (clic para filtrar)</span>
              {selectedTrackId !== 'all' && (
                <button
                  onClick={() => setSelectedTrackId('all')}
                  className="text-indigo-400 hover:underline"
                >
                  Ver todas
                </button>
              )}
            </div>

            <div className="divide-y border-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {INITIAL_TRACKS.map((track) => {
                const trackMissions = INITIAL_MISSIONS.filter((m) => m.trackId === track.id);
                const total = trackMissions.length;
                const done = trackMissions.filter((m) => completedMissionIds.includes(m.id)).length;
                const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                const activeFilter = selectedTrackId === track.id;

                return (
                  <div
                    key={track.id}
                    onClick={() =>
                      setSelectedTrackId(activeFilter ? 'all' : track.id)
                    }
                    className={`flex cursor-pointer items-center justify-between rounded px-2 -mx-2 py-3 transition ${
                      activeFilter ? 'bg-indigo-500/10' : 'hover:bg-white/[0.02]'
                    }`}
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="min-w-0 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          0{track.order}
                        </span>
                        <span className="text-xs font-medium text-[var(--text-primary)]">
                          {track.title}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate pl-6 text-[11.5px] text-[var(--text-secondary)]">
                        {track.subtitle}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {done}/{total}
                      </span>
                      <div className="h-1 w-16 overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full bg-indigo-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Hairline Mission List */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <span>Misiones ({visibleMissions.length})</span>
              <span>Estado</span>
            </div>

            <div className="divide-y border-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {visibleMissions.map((mission) => {
                const done = completedMissionIds.includes(mission.id);
                return (
                  <button
                    key={mission.id}
                    onClick={() => openMission(mission.id)}
                    className="flex w-full items-center justify-between rounded px-2 -mx-2 py-2.5 text-left transition hover:bg-white/[0.025]"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex items-center gap-3">
                      {mission.type === 'bug_hunt' ? (
                        <Bug className="h-3.5 w-3.5 text-amber-400" strokeWidth={1.6} />
                      ) : mission.type === 'audit_ai' ? (
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-400" strokeWidth={1.6} />
                      ) : (
                        <Code2 className="h-3.5 w-3.5 text-indigo-400" strokeWidth={1.6} />
                      )}
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {mission.title}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {mission.estimatedMinutes}m
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {done ? (
                        <span className="flex items-center gap-1 font-mono text-[11px] text-emerald-400">
                          <Check className="h-3 w-3" />
                          Hecho
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">Abrir</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <NewProjectModal open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
    </>
  );
}
