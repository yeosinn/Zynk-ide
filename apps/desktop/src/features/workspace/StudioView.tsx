import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Eye,
  FlaskConical,
  GitBranch,
  Lightbulb,
  Maximize2,
  Minimize2,
  NotebookPen,
  PanelLeft,
  PanelRight,
  Play,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { findNextMission } from '../../core/curriculum';
import { INITIAL_MISSIONS, useZynkStore } from '../../core/store';
import { createYjsCollabSession, type YjsCollabSession } from '../../core/apiClient';
import { ZynkMonacoEditor } from '../../components/ZynkMonacoEditor';
import { TerminalDrawer } from '../runner/TerminalDrawer';
import { MinimalFlowPreview } from '../xray-flow/MinimalFlowPreview';
import { HintsPanel } from '../tutor/HintsPanel';
import { NotesPanel } from './NotesPanel';
import { FriendsMiniDrawer } from '../social/FriendsMiniDrawer';

export function StudioView() {
  const {
    openTabs,
    activeTab,
    filesByMission,
    testResultsByMission,
    completedMissionIds,
    isRunning,
    zenMode,
    leftPanelOpen,
    rightPanelOpen,
    rightTab,
    collabRoomId,
    serverUrl,
    currentUser,
    openMission,
    advanceToNextMission,
    setLearnSubView,
    setActiveTab,
    closeTab,
    openAllMissionTabs,
    updateActiveMissionFile,
    runCurrentMissionCode,
    runCurrentMissionTests,
    toggleZenMode,
    toggleLeftPanel,
    toggleRightPanel,
    setRightTab,
    getActiveMission,
  } = useZynkStore();

  const mission = getActiveMission();
  const [selectedPredictByMission, setSelectedPredictByMission] = useState<Record<string, number>>({});
  const [collabSession, setCollabSession] = useState<YjsCollabSession | null>(null);
  const [showWebPreview, setShowWebPreview] = useState(true);

  const activeFileMeta = mission.files.find((f) => f.name === activeTab) ?? mission.files[0];
  const activeCode = filesByMission[mission.id]?.[activeFileMeta.name] ?? activeFileMeta.content;
  const isWebPreviewMission = mission.files.some((f) => f.language === 'html' || f.language === 'css');
  const missionHtml = mission.files
    .filter((f) => f.language === 'html')
    .map((f) => filesByMission[mission.id]?.[f.name] ?? f.content)
    .join('\n');
  const missionCss = mission.files
    .filter((f) => f.language === 'css')
    .map((f) => filesByMission[mission.id]?.[f.name] ?? f.content)
    .join('\n');
  const combinedSrcDoc = `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>body{margin:16px;font-family:Inter,system-ui,sans-serif;background:#0b0e14;color:#e5e7eb;line-height:1.5;}a{color:#818cf8;}input,button{font:inherit;}table{border-collapse:collapse;width:100%;}th,td{border:1px solid rgba(255,255,255,0.14);padding:6px 10px;text-align:left;}\n${missionCss}\n</style></head><body>\n${missionHtml}\n</body></html>`;
  const testResults = testResultsByMission[mission.id];
  const isCompleted = completedMissionIds.includes(mission.id);
  const nextMission = findNextMission(mission.id, completedMissionIds);
  const passedCount = testResults ? testResults.filter((r) => r.passed).length : 0;
  const allPassedNow = Boolean(
    testResults && testResults.length > 0 && passedCount === testResults.length
  );
  const selectedPredict = selectedPredictByMission[mission.id] ?? null;

  useEffect(() => {
    if (!collabRoomId) {
      setCollabSession(null);
      return;
    }

    const session = createYjsCollabSession(
      serverUrl,
      collabRoomId,
      currentUser?.username ?? 'Invitado',
      activeCode
    );
    setCollabSession(session);
    return () => {
      session.destroy();
    };
  }, [collabRoomId, serverUrl, currentUser?.username]);

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left Mission Guide Pane */}
      {leftPanelOpen && (
        <aside
          className="flex w-72 shrink-0 flex-col justify-between overflow-y-auto border-r xl:w-80"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div>
            <div
              className="flex h-9 items-center gap-2 border-b px-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <button
                onClick={() => setLearnSubView('overview')}
                className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
                title="Volver a Rutas y Misiones"
              >
                <ArrowLeft className="h-3 w-3" />
                Rutas
              </button>
              <span className="text-[var(--text-muted)]">|</span>
              <select
                value={mission.id}
                onChange={(e) => openMission(e.target.value)}
                className="min-w-0 flex-1 cursor-pointer bg-transparent text-xs font-medium text-[var(--text-primary)] outline-none"
              >
                {INITIAL_MISSIONS.map((m) => (
                  <option key={m.id} value={m.id} className="bg-[#0e1015] text-[#f3f4f6]">
                    {completedMissionIds.includes(m.id) ? '✓ ' : ''}
                    {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-5 p-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-indigo-400">
                    {mission.type === 'bug_hunt'
                      ? 'Bug Hunt'
                      : mission.type === 'audit_ai'
                        ? 'Audita IA'
                        : mission.type === 'visual_logic'
                          ? 'Flujo Visual'
                          : 'Reto'}
                  </span>
                  {isCompleted && (
                    <span className="font-mono text-[10px] text-emerald-400">Completado</span>
                  )}
                </div>
                <h2 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  {mission.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {mission.conceptSummaryMd}
                </p>
              </div>

              {mission.predictQuestion && (
                <div
                  className="space-y-2 border-t pt-4"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">
                    Predice la salida
                  </div>
                  <pre
                    className="overflow-x-auto rounded border p-2 font-mono text-[11px] text-[var(--text-secondary)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    {mission.predictQuestion.snippet}
                  </pre>
                  <div className="grid grid-cols-2 gap-1.5">
                    {mission.predictQuestion.options.map((opt, idx) => {
                      const chosen = selectedPredict === idx;
                      const isRight = idx === mission.predictQuestion!.answerIndex;
                      let cls = 'border-[var(--border-hairline)] text-[var(--text-secondary)]';
                      if (chosen) {
                        cls = isRight
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                          : 'border-red-500/50 bg-red-500/10 text-red-400';
                      }
                      return (
                        <button
                          key={opt}
                          onClick={() =>
                            setSelectedPredictByMission((prev) => ({
                              ...prev,
                              [mission.id]: idx,
                            }))
                          }
                          className={`rounded border px-2 py-1 text-left font-mono text-[11px] transition ${cls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {selectedPredict !== null && (
                    <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                      {mission.predictQuestion.explanation}
                    </p>
                  )}
                </div>
              )}

              <div
                className="space-y-2 border-t pt-4"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Requisitos
                </div>
                <div className="space-y-2">
                  {mission.testsSummary.map((summary) => {
                    const result = testResults?.find((r) => r.id === summary.id);
                    const passed = result?.passed;
                    return (
                      <div key={summary.id} className="text-xs">
                        <div className="flex items-start gap-2">
                          {passed === true ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : passed === false ? (
                            <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                          ) : (
                            <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          )}
                          <span className="leading-snug text-[var(--text-secondary)]">
                            {summary.label}
                          </span>
                        </div>
                        {result?.error && (
                          <div className="mt-0.5 pl-5 font-mono text-[10.5px] text-red-400">
                            {result.error}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Clear feedback box under Requisitos */}
                {allPassedNow || isCompleted ? (
                  <div className="mt-3 space-y-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-2.5 text-xs">
                    <div className="font-semibold text-emerald-300">
                      ¡Bien hecho! Misión superada (+100 XP)
                    </div>
                    <button
                      onClick={() => advanceToNextMission()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500"
                    >
                      <span>{nextMission ? `Siguiente: ${nextMission.title}` : 'Ver todas las rutas'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : testResults && testResults.length > 0 ? (
                  <div className="mt-3 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                    Casi: superaste <strong>{passedCount}/{testResults.length}</strong> criterios. Revisa los círculos en rojo o abre <strong>Pistas & Tutor IA</strong>.
                  </div>
                ) : (
                  <div
                    className="mt-3 rounded-lg border p-2 text-[11px] text-[var(--text-muted)]"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    Edita el código y pulsa <strong className="text-[var(--text-secondary)]">Comprobar</strong> abajo para ver si está bien o mal.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5 border-t p-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex gap-1.5">
              <button
                disabled={isRunning}
                onClick={() => void runCurrentMissionCode()}
                className="flex items-center justify-center gap-1 rounded-md border px-2.5 py-1.5 text-xs text-[var(--text-secondary)] transition hover:bg-white/[0.04] hover:text-[var(--text-primary)] disabled:opacity-40"
                style={{ borderColor: 'var(--border-hairline)' }}
                title="Ejecutar / previsualizar código (Ctrl+Enter)"
              >
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                Ejecutar
              </button>
              <button
                disabled={isRunning}
                onClick={() => void runCurrentMissionTests()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-indigo-600 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-40"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Comprobar
              </button>
            </div>
            <button
              onClick={() => setRightTab('hints')}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
              Pistas & Tutor IA
            </button>
          </div>
        </aside>
      )}

      {/* Center Monaco Editor + Tabs + Docked Terminal */}
      <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div
          className="flex h-9 shrink-0 items-center justify-between border-b px-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center gap-1 overflow-x-auto">
            {openTabs.map((tab) => {
              const isActive = tab === activeFileMeta.name;
              return (
                <div
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`group flex cursor-pointer items-center gap-2 rounded px-2.5 py-1 font-mono text-[11.5px] transition ${
                    isActive
                      ? 'bg-white/[0.07] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  <span>{tab}</span>
                  {openTabs.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab);
                      }}
                      className="rounded opacity-0 transition hover:bg-white/10 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
            {collabRoomId && (
              <span className="ml-2 rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] text-indigo-400">
                Yjs · {collabRoomId}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 text-[var(--text-muted)]">
            {isWebPreviewMission && (
              <button
                onClick={() => setShowWebPreview((v) => !v)}
                className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition ${
                  showWebPreview
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : 'hover:bg-white/[0.06] hover:text-[var(--text-primary)]'
                }`}
                title="Mostrar u ocultar Vista Previa HTML/CSS en vivo"
              >
                <Eye className="h-3 w-3" />
                Vista previa
              </button>
            )}
            {openTabs.length < mission.files.length && (
              <button
                onClick={openAllMissionTabs}
                className="rounded p-1 transition hover:text-[var(--text-primary)]"
                title="Reabrir pestañas"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
            <button onClick={toggleLeftPanel} className="rounded p-1 hover:text-[var(--text-primary)]" title="Panel izquierdo">
              <PanelLeft className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => toggleRightPanel()} className="rounded p-1 hover:text-[var(--text-primary)]" title="Panel derecho">
              <PanelRight className="h-3.5 w-3.5" />
            </button>
            <button onClick={toggleZenMode} className="rounded p-1 hover:text-[var(--text-primary)]" title="Modo Zen (Ctrl+\)">
              {zenMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className={isWebPreviewMission && showWebPreview ? 'min-w-0 flex-1 overflow-hidden' : 'min-w-0 flex-1 overflow-hidden'}>
            <ZynkMonacoEditor
              filename={`mission/${mission.id}/${activeFileMeta.name}`}
              value={activeCode}
              readOnly={Boolean(activeFileMeta.readOnly)}
              onChange={(val) => updateActiveMissionFile(val)}
              yjsSession={!activeFileMeta.readOnly ? collabSession : null}
            />
          </div>
          {isWebPreviewMission && showWebPreview && (
            <div
              className="flex w-[44%] min-w-[240px] shrink-0 flex-col border-l"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: '#0b0e14' }}
            >
              <div
                className="flex h-7 shrink-0 items-center justify-between border-b px-2.5 text-[10.5px] font-medium text-[var(--text-muted)]"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
              >
                <span>Vista previa en vivo (HTML / CSS)</span>
                <span className="font-mono text-[9.5px] text-emerald-400">Live</span>
              </div>
              <iframe
                title="Studio Live Preview"
                sandbox="allow-scripts"
                srcDoc={combinedSrcDoc}
                className="min-h-0 w-full flex-1 border-0 bg-[#0b0e14]"
              />
            </div>
          )}
        </div>

        <TerminalDrawer showTestTab />
      </section>

      {/* Right Tool Drawer */}
      {rightPanelOpen && (
        <aside
          className="flex w-72 shrink-0 flex-col border-l"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="grid h-9 shrink-0 grid-cols-4 border-b text-[10.5px]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <button
              onClick={() => setRightTab('flow')}
              className={`flex items-center justify-center gap-1 border-b-2 transition ${
                rightTab === 'flow'
                  ? 'border-indigo-500 text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <GitBranch className="h-3 w-3" />
              Flujo
            </button>
            <button
              onClick={() => setRightTab('hints')}
              className={`flex items-center justify-center gap-1 border-b-2 transition ${
                rightTab === 'hints'
                  ? 'border-indigo-500 text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <Lightbulb className="h-3 w-3" />
              Tutor
            </button>
            <button
              onClick={() => setRightTab('notes')}
              className={`flex items-center justify-center gap-1 border-b-2 transition ${
                rightTab === 'notes'
                  ? 'border-indigo-500 text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <NotebookPen className="h-3 w-3" />
              Notas
            </button>
            <button
              onClick={() => setRightTab('friends')}
              className={`flex items-center justify-center gap-1 border-b-2 transition ${
                rightTab === 'friends'
                  ? 'border-indigo-500 text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <Users className="h-3 w-3" />
              Social
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {rightTab === 'flow' && <MinimalFlowPreview />}
            {rightTab === 'hints' && <HintsPanel />}
            {rightTab === 'notes' && <NotesPanel />}
            {rightTab === 'friends' && <FriendsMiniDrawer />}
          </div>
        </aside>
      )}
    </div>
  );
}
