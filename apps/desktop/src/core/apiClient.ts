import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import type {
  AchievementItem,
  FriendRecord,
  FriendSolution,
  MarketplaceExtensionRecord,
  PresenceUser,
  ServerUser,
  SharedSnippetDetail,
  SharedSnippetSummary,
  ZynkExtensionManifest,
} from '@zynkide/shared';

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;

export async function apiRequest<T>(
  serverUrl: string,
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const base = serverUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${base}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export async function checkServerHealth(serverUrl: string) {
  return apiRequest<{ status: string; service: string; db: string }>(serverUrl, '/api/health');
}

export async function registerAccount(
  serverUrl: string,
  payload: { username: string; email: string; password: string; displayName?: string }
) {
  return apiRequest<{ user: ServerUser; accessToken: string; refreshToken: string }>(
    serverUrl,
    '/api/auth/register',
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function loginAccount(
  serverUrl: string,
  payload: { login: string; password: string }
) {
  return apiRequest<{ user: ServerUser; accessToken: string; refreshToken: string }>(
    serverUrl,
    '/api/auth/login',
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function fetchMe(serverUrl: string, token: string) {
  return apiRequest<{ user: ServerUser }>(serverUrl, '/api/me', {}, token);
}

export async function syncProgress(
  serverUrl: string,
  token: string,
  completions: { missionId: string; bestCode: string }[]
) {
  return apiRequest<{ totalCompleted: number }>(
    serverUrl,
    '/api/sync/progress',
    { method: 'POST', body: JSON.stringify({ completions }) },
    token
  );
}

export async function fetchAchievements(serverUrl: string, token: string) {
  return apiRequest<{ achievements: AchievementItem[] }>(
    serverUrl,
    '/api/achievements',
    {},
    token
  );
}

export async function fetchFriends(serverUrl: string, token: string) {
  return apiRequest<{ friends: FriendRecord[] }>(serverUrl, '/api/friends', {}, token);
}

export async function sendFriendRequest(serverUrl: string, token: string, query: string) {
  return apiRequest<{ friendshipId: string }>(
    serverUrl,
    '/api/friends/request',
    { method: 'POST', body: JSON.stringify({ query }) },
    token
  );
}

export async function acceptFriendRequest(serverUrl: string, token: string, id: string) {
  return apiRequest<{ ok: boolean }>(
    serverUrl,
    `/api/friends/${id}/accept`,
    { method: 'POST' },
    token
  );
}

export async function removeFriend(serverUrl: string, token: string, id: string) {
  return apiRequest<{ ok: boolean }>(
    serverUrl,
    `/api/friends/${id}`,
    { method: 'DELETE' },
    token
  );
}

export async function createSnippet(
  serverUrl: string,
  token: string,
  payload: { title: string; missionId?: string; files: { name: string; content: string }[] }
) {
  return apiRequest<{ snippet: { slug: string; title: string } }>(
    serverUrl,
    '/api/snippets',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function fetchSnippetFeed(serverUrl: string, token: string) {
  return apiRequest<{ snippets: SharedSnippetSummary[] }>(
    serverUrl,
    '/api/snippets/feed',
    {},
    token
  );
}

export async function fetchSnippetBySlug(serverUrl: string, slug: string) {
  return apiRequest<{ snippet: SharedSnippetDetail }>(serverUrl, `/api/snippets/${slug}`);
}

export async function fetchFriendSolutions(
  serverUrl: string,
  token: string,
  missionId: string
) {
  return apiRequest<{ solutions: FriendSolution[] }>(
    serverUrl,
    `/api/missions/${missionId}/friend-solutions`,
    {},
    token
  );
}

export async function fetchMarketplaceExtensions(
  serverUrl: string,
  query = '',
  category = 'all'
) {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (category && category !== 'all') params.set('category', category);
  const qs = params.toString();
  return apiRequest<{ extensions: MarketplaceExtensionRecord[] }>(
    serverUrl,
    `/api/extensions${qs ? `?${qs}` : ''}`
  );
}

export async function downloadMarketplaceExtension(serverUrl: string, slug: string) {
  return apiRequest<{ extension: MarketplaceExtensionRecord }>(
    serverUrl,
    `/api/extensions/${encodeURIComponent(slug)}`
  );
}

export async function publishMarketplaceExtension(
  serverUrl: string,
  token: string,
  payload: {
    slug: string;
    name: string;
    version: string;
    description: string;
    category: string;
    manifest: ZynkExtensionManifest;
    files: Record<string, string>;
  }
) {
  return apiRequest<{ extension: MarketplaceExtensionRecord }>(
    serverUrl,
    '/api/extensions',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function deleteMarketplaceExtension(serverUrl: string, token: string, slug: string) {
  return apiRequest<{ ok: boolean }>(
    serverUrl,
    `/api/extensions/${encodeURIComponent(slug)}`,
    { method: 'DELETE' },
    token
  );
}

export function toWsUrl(serverUrl: string, path: string): string {
  const clean = serverUrl.replace(/\/+$/, '');
  if (clean.startsWith('https://')) return `wss://${clean.slice(8)}${path}`;
  if (clean.startsWith('http://')) return `ws://${clean.slice(7)}${path}`;
  return `ws://${clean}${path}`;
}

export function connectPresenceSocket(
  serverUrl: string,
  token: string,
  onPresenceList: (users: PresenceUser[]) => void
) {
  const ws = new WebSocket(toWsUrl(serverUrl, `/ws?token=${encodeURIComponent(token)}`));

  ws.onmessage = (evt) => {
    try {
      const data = JSON.parse(String(evt.data));
      if (data?.type === 'presence:list' && Array.isArray(data.users)) {
        onPresenceList(data.users);
      }
    } catch {
      // ignore
    }
  };

  const pingTimer = window.setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ping' }));
    }
  }, 25_000);

  return {
    sendPresence: (status: string, missionId?: string, missionTitle?: string) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({ type: 'presence:update', status, missionId, missionTitle })
        );
      }
    },
    close: () => {
      window.clearInterval(pingTimer);
      ws.close();
    },
  };
}

export interface YjsCollabSession {
  doc: Y.Doc;
  ytext: Y.Text;
  awareness: awarenessProtocol.Awareness;
  destroy: () => void;
}

export function createYjsCollabSession(
  serverUrl: string,
  roomId: string,
  displayName: string,
  initialContent: string
): YjsCollabSession {
  const doc = new Y.Doc();
  const ytext = doc.getText('codemirror');
  const awareness = new awarenessProtocol.Awareness(doc);

  awareness.setLocalStateField('user', {
    name: displayName || 'Amigo',
    color: '#6366f1',
    colorLight: 'rgba(99, 102, 241, 0.22)',
  });

  const ws = new WebSocket(toWsUrl(serverUrl, `/collab/${encodeURIComponent(roomId)}`));
  ws.binaryType = 'arraybuffer';
  let initialized = false;

  ws.onmessage = (evt) => {
    const data = new Uint8Array(evt.data as ArrayBuffer);
    const decoder = decoding.createDecoder(data);
    const msgType = decoding.readVarUint(decoder);

    if (msgType === MSG_SYNC) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MSG_SYNC);
      syncProtocol.readSyncMessage(decoder, encoder, doc, ws);
      if (encoding.length(encoder) > 1 && ws.readyState === WebSocket.OPEN) {
        ws.send(encoding.toUint8Array(encoder));
      }
      if (!initialized) {
        initialized = true;
        if (ytext.length === 0 && initialContent) {
          ytext.insert(0, initialContent);
        }
      }
    } else if (msgType === MSG_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(
        awareness,
        decoding.readVarUint8Array(decoder),
        ws
      );
    }
  };

  ws.onopen = () => {
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_SYNC);
    syncProtocol.writeSyncStep1(enc, doc);
    ws.send(encoding.toUint8Array(enc));
  };

  const docUpdateHandler = (update: Uint8Array, origin: unknown) => {
    if (origin !== ws && ws.readyState === WebSocket.OPEN) {
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, MSG_SYNC);
      syncProtocol.writeUpdate(enc, update);
      ws.send(encoding.toUint8Array(enc));
    }
  };

  const awarenessHandler = ({
    added,
    updated,
    removed,
  }: {
    added: number[];
    updated: number[];
    removed: number[];
  }) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const changed = added.concat(updated, removed);
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_AWARENESS);
    encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(awareness, changed));
    ws.send(encoding.toUint8Array(enc));
  };

  doc.on('update', docUpdateHandler);
  awareness.on('update', awarenessHandler);

  return {
    doc,
    ytext,
    awareness,
    destroy: () => {
      doc.off('update', docUpdateHandler);
      awareness.off('update', awarenessHandler);
      awareness.destroy();
      doc.destroy();
      ws.close();
    },
  };
}
