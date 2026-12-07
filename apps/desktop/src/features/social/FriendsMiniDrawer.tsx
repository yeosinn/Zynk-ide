import { useState } from 'react';
import { Circle, Copy, Eye, Share2, Users, XCircle } from 'lucide-react';
import { useZynkStore } from '../../core/store';

export function FriendsMiniDrawer() {
  const {
    currentUser,
    friends,
    presenceUsers,
    collabRoomId,
    completedMissionIds,
    friendSolutions,
    getActiveMission,
    shareMissionSnapshot,
    loadFriendSolutions,
    setCollabRoomId,
    setView,
    pushToast,
  } = useZynkStore();

  const mission = getActiveMission();
  const isCompleted = completedMissionIds.includes(mission.id);
  const solutions = friendSolutions[mission.id] ?? [];
  const [roomInput, setRoomInput] = useState('');

  const handleShare = async () => {
    const slug = await shareMissionSnapshot();
    if (slug) {
      await navigator.clipboard?.writeText(slug).catch(() => {});
    }
  };

  const handleStartCollab = () => {
    const code =
      roomInput.trim() || `zynk-${Math.random().toString(36).slice(2, 7)}`;
    setCollabRoomId(code);
    awaitCopy(code);
    pushToast('info', `Sala Yjs activa: ${code}`);
  };

  function awaitCopy(text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
  }

  return (
    <div className="flex h-full flex-col justify-between overflow-y-auto p-3.5">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Social & Pair Collab
          </span>
          {!currentUser && (
            <button
              onClick={() => setView('social')}
              className="text-[10.5px] text-indigo-400 hover:underline"
            >
              Conectar cuenta
            </button>
          )}
        </div>

        {/* Live Pair Programming (Yjs) */}
        <div
          className="space-y-2 rounded-md border p-2.5"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <Users className="h-3.5 w-3.5 text-indigo-400" />
              Pair Programming (Yjs)
            </span>
            {collabRoomId && (
              <button
                onClick={() => setCollabRoomId(null)}
                className="flex items-center gap-1 text-[10.5px] text-red-400 hover:underline"
              >
                <XCircle className="h-3 w-3" />
                Salir
              </button>
            )}
          </div>

          {collabRoomId ? (
            <div className="flex items-center justify-between rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 font-mono text-[11px] text-indigo-300">
              <span>Sala: {collabRoomId}</span>
              <button
                onClick={() => {
                  awaitCopy(collabRoomId);
                  pushToast('info', 'Código copiado');
                }}
                title="Copiar código"
              >
                <Copy className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="flex gap-1.5">
              <input
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="Código de sala (o vacío)"
                className="min-w-0 flex-1 rounded border px-2 py-1 font-mono text-[11px] outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
              <button
                onClick={handleStartCollab}
                className="shrink-0 rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
              >
                Unirse
              </button>
            </div>
          )}
        </div>

        {/* Friends Online Presence */}
        <div className="space-y-1.5">
          <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Amigos ({friends.filter((f) => f.status === 'accepted').length})
          </div>
          {friends.filter((f) => f.status === 'accepted').length === 0 ? (
            <p className="text-[11.5px] text-[var(--text-muted)]">
              Sin amigos añadidos todavía.
            </p>
          ) : (
            friends
              .filter((f) => f.status === 'accepted')
              .map((f) => {
                const live = presenceUsers.find((p) => p.userId === f.friend_user_id);
                return (
                  <div
                    key={f.friendship_id}
                    className="flex items-center justify-between rounded px-2 py-1.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <Circle
                          className={`h-2 w-2 ${
                            live
                              ? 'fill-emerald-500 text-emerald-500'
                              : 'fill-zinc-600 text-zinc-600'
                          }`}
                        />
                        <span className="truncate">@{f.username}</span>
                      </div>
                      {live?.missionTitle && (
                        <div className="truncate pl-3.5 text-[10.5px] text-[var(--text-muted)]">
                          En: {live.missionTitle}
                        </div>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {f.xp} XP
                    </span>
                  </div>
                );
              })
          )}
        </div>

        {/* Compare Friend Solutions */}
        {isCompleted && currentUser && (
          <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              onClick={() => void loadFriendSolutions(mission.id)}
              className="flex w-full items-center justify-center gap-1.5 rounded border py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <Eye className="h-3.5 w-3.5" />
              Ver soluciones de amigos
            </button>
            {solutions.map((sol) => (
              <div
                key={sol.username}
                className="rounded border p-2 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="mb-1 font-medium text-indigo-400">@{sol.username}</div>
                <pre className="max-h-32 overflow-auto font-mono text-[10.5px] text-[var(--text-secondary)]">
                  {sol.best_code}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        onClick={() => void handleShare()}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-indigo-500/40 hover:bg-indigo-500/10"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <Share2 className="h-3.5 w-3.5" />
        Compartir snapshot (1 clic)
      </button>
    </div>
  );
}
