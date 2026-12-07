import { useState } from 'react';
import { ArrowRight, BookOpen, Bug, Check, Code2, Flame, ShieldAlert } from 'lucide-react';
import { useT } from '../../core/i18n';
import { INITIAL_MISSIONS, INITIAL_TRACKS, useZynkStore } from '../../core/store';
import { StudioView } from '../workspace/StudioView';

export function LearnView() {
  const {
    learnSubView,
    completedMissionIds,
    xp,
    currentStreak,
    openMission,
    setView,
  } = useZynkStore();
  const t = useT();

  const [selectedTrackId, setSelectedTrackId] = useState<string>('all');
  const [selectedLang, setSelectedLang] = useState<string>('all');

  if (learnSubView === 'studio') {
    return <StudioView />;
  }

  const nextMission =
    INITIAL_MISSIONS.find((m) => !completedMissionIds.includes(m.id)) ?? INITIAL_MISSIONS[0];

  const langTracks =
    selectedLang === 'all'
      ? INITIAL_TRACKS
      : INITIAL_TRACKS.filter((tr) => (tr.languageBadge ?? 'JS').includes(selectedLang));

  const allowedTrackIds = new Set(langTracks.map((tr) => tr.id));
  const visibleMissions = INITIAL_MISSIONS.filter((m) =>
    selectedTrackId !== 'all' ? m.trackId === selectedTrackId : allowedTrackIds.has(m.trackId)
  );

  return (
    <div className="h-full overflow-y-auto px-8 py-9">
      <div className="mx-auto max-w-3xl space-y-8">
        <section className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-400" />
                <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  {t.navLearn}
                </h1>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Practica HTML5, CSS3 en vivo, JavaScript/TypeScript, Python y SQL con evaluación interactiva.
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
              onClick={() => setView('editor')}
              className="flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs text-[var(--text-secondary)] transition hover:border-indigo-500/40 hover:text-[var(--text-primary)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              Volver al IDE principal
            </button>
          </div>
        </section>

        {/* Learning Tracks */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Rutas por lenguaje (clic para filtrar)
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'HTML5', label: 'HTML5' },
                { id: 'CSS3', label: 'CSS3' },
                { id: 'JS', label: 'JS / TS' },
                { id: 'Python', label: 'Python' },
                { id: 'SQL', label: 'SQL' },
              ].map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => {
                    setSelectedLang(pill.id);
                    setSelectedTrackId('all');
                  }}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10.5px] transition ${
                    selectedLang === pill.id
                      ? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-200'
                      : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
              {selectedTrackId !== 'all' && (
                <button
                  onClick={() => setSelectedTrackId('all')}
                  className="ml-1 text-[11px] text-indigo-400 hover:underline"
                >
                  Ver todas
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] border-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {langTracks.map((track) => {
              const trackMissions = INITIAL_MISSIONS.filter((m) => m.trackId === track.id);
              const total = trackMissions.length;
              const done = trackMissions.filter((m) => completedMissionIds.includes(m.id)).length;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              const activeFilter = selectedTrackId === track.id;

              return (
                <div
                  key={track.id}
                  onClick={() => setSelectedTrackId(activeFilter ? 'all' : track.id)}
                  className={`-mx-2 flex cursor-pointer items-center justify-between rounded px-2 py-3 transition ${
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
                      {track.languageBadge && (
                        <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[9.5px] text-indigo-300">
                          {track.languageBadge}
                        </span>
                      )}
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

        {/* Missions List */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            <span>Misiones ({visibleMissions.length})</span>
            <span>Estado</span>
          </div>

          <div className="divide-y divide-white/[0.06] border-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {visibleMissions.map((mission) => {
              const done = completedMissionIds.includes(mission.id);
              const track = INITIAL_TRACKS.find((tr) => tr.id === mission.trackId);
              return (
                <button
                  key={mission.id}
                  onClick={() => openMission(mission.id)}
                  className="-mx-2 flex w-full items-center justify-between rounded px-2 py-2.5 text-left transition hover:bg-white/[0.025]"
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
                    {track?.languageBadge && (
                      <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--text-secondary)]">
                        {track.languageBadge}
                      </span>
                    )}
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
  );
}
