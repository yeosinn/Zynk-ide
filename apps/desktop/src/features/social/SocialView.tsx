import { useState } from 'react';
import {
  Award,
  Check,
  Circle,
  Code2,
  Copy,
  Flame,
  LogOut,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Terminal,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useZynkStore } from '../../core/store';

const LOCAL_ACHIEVEMENTS = [
  { key: 'first_mission', name: 'Primer Paso', description: 'Completa tu primera misión', icon: Code2 },
  { key: 'bug_hunter', name: 'Caza-Bugs', description: 'Resuelve un reto Bug Hunt', icon: ShieldCheck },
  { key: 'bot_builder', name: 'Bot Architect', description: 'Completa una misión de Bots', icon: Terminal },
  { key: 'five_missions', name: 'En Racha', description: 'Completa 5 misiones distintas', icon: Flame },
];

export function SocialView() {
  const {
    serverUrl,
    currentUser,
    xp,
    currentStreak,
    completedMissionIds,
    friends,
    presenceUsers,
    achievements,
    snippetFeed,
    previewSnippet,
    loginSocial,
    registerSocial,
    logoutSocial,
    refreshSocialData,
    sendFriendReq,
    acceptFriendReq,
    removeFriendReq,
    openSnippetBySlug,
    closeSnippetPreview,
    setSettingsOpen,
    pushToast,
  } = useZynkStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [friendQuery, setFriendQuery] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAuth = async () => {
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginSocial(username || email, password);
      } else {
        await registerSocial(username, email, password);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddFriend = async () => {
    if (!friendQuery.trim()) return;
    try {
      await sendFriendReq(friendQuery);
      setFriendQuery('');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="h-full overflow-y-auto px-8 py-8">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Account Header / Auth */}
        {!currentUser ? (
          <section
            className="grid grid-cols-1 gap-6 border-b pb-8 md:grid-cols-2"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="space-y-2">
              <h1 className="text-base font-semibold text-[var(--text-primary)]">
                Conecta tu cuenta ZynkIDE
              </h1>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Tu progreso en local ({completedMissionIds.length} misiones · {xp} XP · racha {currentStreak}d) se sincronizará automáticamente con tu servidor Docker al iniciar sesión.
              </p>
              <div className="flex items-center gap-2 pt-2 text-[11px] text-[var(--text-muted)]">
                <span className="font-mono">{serverUrl}</span>
                <button
                  onClick={() => setSettingsOpen(true)}
                  className="flex items-center gap-1 text-indigo-400 hover:underline"
                >
                  <Settings className="h-3 w-3" />
                  Cambiar URL
                </button>
              </div>
            </div>

            <div
              className="space-y-3 rounded-lg border p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex gap-4 border-b pb-2 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                <button
                  onClick={() => setMode('login')}
                  className={mode === 'login' ? 'font-medium text-indigo-400' : 'text-[var(--text-muted)]'}
                >
                  Iniciar sesión
                </button>
                <button
                  onClick={() => setMode('register')}
                  className={mode === 'register' ? 'font-medium text-indigo-400' : 'text-[var(--text-muted)]'}
                >
                  Crear cuenta
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={mode === 'login' ? 'Username o email' : 'Username (ej. jordi)'}
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                {mode === 'register' && (
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    className="w-full rounded border px-2.5 py-1.5 outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  />
                )}
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAuth();
                  }}
                  placeholder="Contraseña (mín. 6 caracteres)"
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <button
                  onClick={() => void handleAuth()}
                  disabled={busy}
                  className="w-full rounded bg-indigo-600 py-1.5 font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  {busy ? 'Conectando...' : mode === 'login' ? 'Entrar' : 'Registrarse'}
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section
            className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-center"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 font-mono text-sm font-semibold text-indigo-400">
                {currentUser.username[0]?.toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-semibold text-[var(--text-primary)]">
                    @{currentUser.username}
                  </h1>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(currentUser.friend_code).catch(() => {});
                      pushToast('info', 'Código amigo copiado');
                    }}
                    className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {currentUser.friend_code}
                    <Copy className="h-2.5 w-2.5" />
                  </button>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {xp} XP · Racha {currentStreak}d · {completedMissionIds.length} misiones
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => void refreshSocialData()}
                className="flex items-center gap-1.5 rounded border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sincronizar
              </button>
              <button
                onClick={() => void logoutSocial()}
                className="flex items-center gap-1.5 rounded border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Salir
              </button>
            </div>
          </section>
        )}

        {/* Snapshot Loader + Safe Read-Only Preview */}
        <section className="space-y-3">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Snapshots de código compartidos
            </span>
            <div className="flex gap-1.5">
              <input
                value={slugInput}
                onChange={(e) => setSlugInput(e.target.value)}
                placeholder="Pegar código de snapshot..."
                className="w-52 rounded border px-2.5 py-1 font-mono text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
              <button
                onClick={() => slugInput && void openSnippetBySlug(slugInput)}
                className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:border-indigo-500/40"
              >
                <Search className="h-3 w-3" />
                Abrir
              </button>
            </div>
          </div>

          {previewSnippet && (
            <div
              className="space-y-3 rounded-lg border p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'rgba(99, 102, 241, 0.4)',
              }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {previewSnippet.title}
                  </span>
                  <span className="ml-2 text-[11px] text-[var(--text-muted)]">
                    por @{previewSnippet.author?.username ?? 'anónimo'} · Solo lectura
                  </span>
                </div>
                <button
                  onClick={closeSnippetPreview}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {previewSnippet.files_json.map((f) => (
                <div key={f.name} className="space-y-1">
                  <div className="font-mono text-[11px] text-indigo-400">{f.name}</div>
                  <pre
                    className="max-h-52 overflow-auto rounded border p-3 font-mono text-xs text-[var(--text-secondary)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    {f.content}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {snippetFeed.length > 0 && (
            <div className="divide-y border-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {snippetFeed.map((s) => (
                <button
                  key={s.slug}
                  onClick={() => void openSnippetBySlug(s.slug)}
                  className="flex w-full items-center justify-between py-2 px-1 text-left text-xs hover:bg-white/[0.02]"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <span>
                    <span className="font-medium text-[var(--text-primary)]">{s.title}</span>
                    <span className="ml-2 text-[var(--text-muted)]">@{s.username}</span>
                  </span>
                  <span className="font-mono text-[11px] text-indigo-400">{s.slug}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Friends + Achievements Grid */}
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <section className="space-y-3">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Amigos
            </div>

            {currentUser && (
              <div className="flex gap-1.5">
                <input
                  value={friendQuery}
                  onChange={(e) => setFriendQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddFriend();
                  }}
                  placeholder="@username o código ZYNK-XXXX"
                  className="flex-1 rounded border px-2.5 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <button
                  onClick={() => void handleAddFriend()}
                  className="flex items-center gap-1 rounded bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Añadir
                </button>
              </div>
            )}

            <div className="divide-y border-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {friends.length === 0 ? (
                <div className="py-4 text-xs text-[var(--text-muted)]">
                  {currentUser ? 'Añade a tus amigos con su @username o código.' : 'Conecta tu cuenta para gestionar amigos.'}
                </div>
              ) : (
                friends.map((f) => {
                  const live = presenceUsers.find((p) => p.userId === f.friend_user_id);
                  const incomingPending =
                    f.status === 'pending' && f.requester_id !== currentUser?.id;
                  return (
                    <div
                      key={f.friendship_id}
                      className="flex items-center justify-between py-2.5 text-xs"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <div>
                        <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                          <Circle
                            className={`h-2 w-2 ${
                              live ? 'fill-emerald-500 text-emerald-500' : 'fill-zinc-600 text-zinc-600'
                            }`}
                          />
                          @{f.username}
                          {f.status === 'pending' && (
                            <span className="text-[10px] text-amber-400">
                              ({incomingPending ? 'te invitó' : 'pendiente'})
                            </span>
                          )}
                        </div>
                        {live?.missionTitle && (
                          <div className="pl-4 text-[11px] text-[var(--text-muted)]">
                            En: {live.missionTitle}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {incomingPending && (
                          <button
                            onClick={() => void acceptFriendReq(f.friendship_id)}
                            className="rounded border border-emerald-500/40 bg-emerald-500/10 p-1 text-emerald-400"
                            title="Aceptar"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => void removeFriendReq(f.friendship_id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-red-400"
                          title="Eliminar"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <Award className="h-3.5 w-3.5" />
              Logros
            </div>

            <div className="divide-y border-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {(achievements.length > 0
                ? achievements
                : LOCAL_ACHIEVEMENTS.map((a) => ({
                    ...a,
                    unlocked:
                      (a.key === 'first_mission' && completedMissionIds.length > 0) ||
                      (a.key === 'bug_hunter' && completedMissionIds.some((id) => id.includes('bug'))) ||
                      (a.key === 'bot_builder' && completedMissionIds.some((id) => id.startsWith('bot-'))) ||
                      (a.key === 'five_missions' && completedMissionIds.length >= 5),
                    unlockedAt: null,
                  }))
              ).map((item) => (
                <div
                  key={item.key}
                  className={`flex items-center justify-between py-2.5 text-xs ${
                    item.unlocked ? '' : 'opacity-45'
                  }`}
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{item.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{item.description}</div>
                  </div>
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                    {item.unlocked ? '✓' : '—'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
