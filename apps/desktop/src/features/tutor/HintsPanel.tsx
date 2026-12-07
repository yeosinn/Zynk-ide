import { useState } from 'react';
import { Lightbulb, Lock, Send, Sparkles } from 'lucide-react';
import { runUnifiedAi, type AiChatMessage } from '../../core/aiEngine';
import { useZynkStore } from '../../core/store';

export function HintsPanel() {
  const mission = useZynkStore((s) => s.getActiveMission());
  const unlockedCount = useZynkStore((s) => s.unlockedHintsByMission[mission.id] ?? 0);
  const unlockNextHint = useZynkStore((s) => s.unlockNextHint);
  const aiConfig = useZynkStore((s) => s.aiConfig);
  const pureCodeMode = useZynkStore((s) => s.pureCodeMode);
  const filesByMission = useZynkStore((s) => s.filesByMission);
  const consoleEntries = useZynkStore((s) => s.consoleEntries);
  const setSettingsOpen = useZynkStore((s) => s.setSettingsOpen);

  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [asking, setAsking] = useState(false);

  const handleAskAi = async () => {
    const q = question.trim();
    if (!q || asking) return;
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setQuestion('');
    setAsking(true);

    const lastErr =
      [...consoleEntries]
        .reverse()
        .find((e) => e.level === 'stderr' || e.level === 'fail')?.text ?? '';
    const userCode =
      filesByMission[mission.id]?.[mission.solutionFilename] ?? mission.files[0].content;

    try {
      const reply = await runUnifiedAi({
        mode: 'tutor',
        config: aiConfig,
        filename: mission.solutionFilename,
        code: userCode,
        lastError: lastErr,
        missionSummary: mission.conceptSummaryMd,
        question: q,
      });
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: err instanceof Error ? err.message : String(err) },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="flex h-full flex-col justify-between overflow-y-auto p-3.5">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Pistas Curadas
          </span>
          <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
            {unlockedCount}/{mission.hints.length}
          </span>
        </div>

        <div className="space-y-2">
          {mission.hints.map((hint, idx) => {
            const unlocked = idx < unlockedCount;
            return (
              <div
                key={idx}
                className="rounded-md border p-2.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                  {unlocked ? (
                    <Lightbulb className="h-3 w-3 text-amber-400" />
                  ) : (
                    <Lock className="h-3 w-3" />
                  )}
                  Pista {idx + 1}
                </div>
                {unlocked ? (
                  <p className="text-[var(--text-primary)]">{hint}</p>
                ) : (
                  <p className="italic text-[var(--text-muted)]">Bloqueada</p>
                )}
              </div>
            );
          })}

          {unlockedCount < mission.hints.length && (
            <button
              onClick={unlockNextHint}
              className="w-full rounded-md border py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-indigo-500/40 hover:bg-indigo-500/10"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              Desbloquear pista {unlockedCount + 1}
            </button>
          )}
        </div>

        {!pureCodeMode && (
          <div
            className="space-y-2.5 border-t pt-3"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                <Sparkles className="h-3 w-3 text-indigo-400" />
                Tutor Socrático IA
              </span>
              <button
                onClick={() => setSettingsOpen(true)}
                className="text-[10.5px] text-indigo-400 hover:underline"
              >
                {aiConfig.provider === 'none' ? 'Configurar' : aiConfig.provider}
              </button>
            </div>

            {messages.length > 0 && (
              <div className="max-h-44 space-y-2 overflow-y-auto">
                {messages.map((m, i) => (
                  <div
                    key={i}
                    className={`rounded-md px-2.5 py-2 text-[11.5px] leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-indigo-500/15 text-[var(--text-primary)]'
                        : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {m.content}
                  </div>
                ))}
              </div>
            )}

            <div
              className="flex items-center gap-1.5 rounded-md border px-2 py-1"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAskAi();
                }}
                placeholder="¿Qué no entiendes de este error?"
                className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
              />
              <button
                onClick={() => void handleAskAi()}
                disabled={asking}
                className="rounded p-1 text-indigo-400 transition hover:bg-indigo-500/15 disabled:opacity-40"
                title="Preguntar al tutor"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
