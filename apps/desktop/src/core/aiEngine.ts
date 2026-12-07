import type { AiImageAttachment, AiTutorConfig, DiscoveredSkill } from '@zynkide/shared';

export interface SearchReplaceHunk {
  search: string;
  replace: string;
}

export interface ProposedAiPatchItem {
  action: 'modify' | 'create' | 'delete' | 'move';
  filePath?: string;
  moveToPath?: string;
  code?: string;
  hunks?: SearchReplaceHunk[];
}

export interface AiUsageInfo {
  provider: AiTutorConfig['provider'];
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  durationMs: number;
  finishReason?: string;
  rateLimitRemainingRequests?: string;
  rateLimitRemainingTokens?: string;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
  imagePreviews?: string[];
  attachedNames?: string[];
  proposedCode?: string;
  proposedPatches?: ProposedAiPatchItem[];
  resolvedModel?: string;
  usage?: AiUsageInfo;
  truncated?: boolean;
  timestamp?: number;
}

export interface AiChatThread {
  id: string;
  title: string;
  updatedAt: number;
  messages: AiChatMessage[];
}

const TUTOR_SYSTEM = `Eres el Tutor Socrático de ZynkIDE.
Reglas:
1. Responde en español conciso (máx 4-5 líneas).
2. NUNCA regales el código completo de la solución.
3. Da pistas conceptuales basadas en el código, imágenes o error del alumno.`;

const AGENT_SYSTEM = `Eres Zynk Agent, un ingeniero asistente integrado en ZynkIDE.
Reglas:
1. Responde en español claro, directo y bien estructurado en Markdown.
2. Analiza el archivo activo, los archivos adjuntos, errores y capturas de pantalla si las hay.
3. SIEMPRE que el usuario pida modificar, poner, quitar o mover código/archivos, explica brevemente los cambios y usa EXCLUSIVAMENTE estas etiquetas (NUNCA las metas dentro de bloques \`\`\`markdown ni uses \`\`\`zynk_patch):
   - Edición quirúrgica para poner, quitar o mover bloques en archivos existentes (preferida en archivos medianos/largos):
<<<ZYNK_EDIT file="ruta/relativa/del/archivo.ts">>>
<<<SEARCH>>>
líneas exactas actuales a sustituir o eliminar
===
líneas nuevas (déjalo vacío para quitar ese código)
<<<REPLACE>>>
<<<END_ZYNK_EDIT>>>
   - Reescritura completa o creación de archivo nuevo (sin abreviar con "// ..."):
<<<ZYNK_PATCH file="ruta/relativa/del/archivo.ts">>>
código completo del archivo
<<<END_ZYNK_PATCH>>>
   - Mover o renombrar archivo / eliminar archivo obsoleto:
<<<ZYNK_MOVE from="origen.ts" to="destino.ts">>>
<<<ZYNK_DELETE file="obsoleto.ts">>>
4. Para mover código de un archivo A a un archivo B, emite un ZYNK_EDIT en A (quitar) y otro ZYNK_EDIT o ZYNK_PATCH en B (poner).
5. Si el usuario solo hace una pregunta conceptual o de explicación, responde sin emitir etiquetas ZYNK_*.`;

function normalizeEol(s: string): string {
  return s.replace(/\r\n/g, '\n');
}

function stripOuterFences(raw: string): string {
  return raw
    .replace(/^```[a-zA-Z0-9_-]*\r?\n/, '')
    .replace(/\r?\n```$/, '')
    .trim();
}

function parseEditHunks(body: string): SearchReplaceHunk[] {
  const hunks: SearchReplaceHunk[] = [];
  const norm = normalizeEol(body);
  const rx = /<<<SEARCH>>>\n?([\s\S]*?)\n?===\n?([\s\S]*?)\n?<<<REPLACE>>>/g;
  for (const m of norm.matchAll(rx)) {
    hunks.push({
      search: m[1].replace(/\n$/, ''),
      replace: m[2].replace(/\n$/, ''),
    });
  }
  if (hunks.length > 0) return hunks;

  // Fallback syntax tolerance: <<<SEARCH>>> ... <<<REPLACE>>> ... <<<END>>>
  const rxAlt = /<<<SEARCH>>>\n?([\s\S]*?)\n?<<<REPLACE>>>\n?([\s\S]*?)\n?(?:<<<END>>>|$)/g;
  for (const m of norm.matchAll(rxAlt)) {
    hunks.push({
      search: m[1].replace(/\n$/, ''),
      replace: m[2].replace(/\n$/, ''),
    });
  }
  return hunks;
}

/**
 * Applies surgical search/replace hunks with exact + whitespace-tolerant matching.
 */
export function applySearchReplaceHunks(
  original: string,
  hunks: SearchReplaceHunk[]
): { ok: boolean; result: string; appliedCount: number; failedSearches: string[] } {
  const useCrlf = original.includes('\r\n');
  let cur = normalizeEol(original);
  let appliedCount = 0;
  const failedSearches: string[] = [];

  for (const h of hunks) {
    const search = normalizeEol(h.search);
    const replace = normalizeEol(h.replace);

    if (!search.trim()) {
      if (replace) {
        cur = cur.endsWith('\n') || cur === '' ? `${cur}${replace}` : `${cur}\n${replace}`;
        appliedCount++;
      }
      continue;
    }

    const exactIdx = cur.indexOf(search);
    if (exactIdx !== -1) {
      const before = cur.slice(0, exactIdx);
      const after = cur.slice(exactIdx + search.length);
      cur =
        !replace && before.endsWith('\n') && after.startsWith('\n')
          ? `${before}${after.slice(1)}`
          : `${before}${replace}${after}`;
      appliedCount++;
      continue;
    }

    // Fallback: line-by-line match ignoring trailing spaces, then ignoring leading indent
    const curLines = cur.split('\n');
    const searchLines = search.split('\n');
    const matchStart = (ignoreIndent: boolean): number => {
      if (searchLines.length === 0 || searchLines.length > curLines.length) return -1;
      for (let i = 0; i <= curLines.length - searchLines.length; i++) {
        let allMatch = true;
        for (let j = 0; j < searchLines.length; j++) {
          const a = ignoreIndent ? curLines[i + j].trim() : curLines[i + j].trimEnd();
          const b = ignoreIndent ? searchLines[j].trim() : searchLines[j].trimEnd();
          if (a !== b) {
            allMatch = false;
            break;
          }
        }
        if (allMatch) return i;
      }
      return -1;
    };

    let idx = matchStart(false);
    if (idx < 0) idx = matchStart(true);

    if (idx >= 0) {
      const repLines = replace === '' ? [] : replace.split('\n');
      curLines.splice(idx, searchLines.length, ...repLines);
      cur = curLines.join('\n');
      appliedCount++;
    } else {
      failedSearches.push(search.slice(0, 80));
    }
  }

  return {
    ok: failedSearches.length === 0 && appliedCount > 0,
    result: useCrlf ? cur.replace(/\n/g, '\r\n') : cur,
    appliedCount,
    failedSearches,
  };
}

const RX_FULL_TAG =
  /<<<ZYNK_(?:PATCH|CREATE)(?:\s+file\s*=\s*["']([^"']+)["'])?\s*>{2,3}\s*([\s\S]*?)\s*(?:<<<END_ZYNK_(?:PATCH|CREATE)>{2,3}|<<<END_ZYNK>{2,3}|$)/g;
const RX_FENCED_PATCH =
  /```[ \t]*zynk_patch(?:[ \t]+(?:file\s*=\s*["']?([^"'\n`]+)["']?|([^\n`]+)))?\n([\s\S]*?)(?:<<<END_ZYNK_PATCH>{2,3}\s*(?:```)?|```|$)/gi;
const RX_EDIT_TAG =
  /<<<ZYNK_EDIT(?:\s+file\s*=\s*["']([^"']+)["'])?\s*>{2,3}\s*([\s\S]*?)\s*(?:<<<END_ZYNK_EDIT>{2,3}|<<<END_ZYNK>{2,3}|$)/g;
const RX_FENCED_EDIT =
  /```[ \t]*zynk_edit(?:[ \t]+(?:file\s*=\s*["']?([^"'\n`]+)["']?))?\n([\s\S]*?)(?:<<<END_ZYNK_EDIT>{2,3}\s*(?:```)?|```|$)/gi;
const RX_DELETE_TAG =
  /<<<ZYNK_DELETE\s+file\s*=\s*["']([^"']+)["']\s*>{2,3}(?:\s*<<<END_ZYNK_DELETE>{2,3})?/g;
const RX_MOVE_TAG =
  /<<<ZYNK_MOVE\s+from\s*=\s*["']([^"']+)["']\s+to\s*=\s*["']([^"']+)["']\s*>{2,3}(?:\s*<<<END_ZYNK_MOVE>{2,3})?/g;

export function extractProposedPatches(text: string): ProposedAiPatchItem[] {
  const entries: { index: number; item: ProposedAiPatchItem }[] = [];
  const norm = normalizeEol(text);

  for (const m of norm.matchAll(new RegExp(RX_FULL_TAG.source, RX_FULL_TAG.flags))) {
    const filePath = m[1]?.trim() || undefined;
    const rawCode = stripOuterFences(m[2] ?? '');
    if (rawCode) {
      entries.push({
        index: m.index ?? 0,
        item: {
          action: m[0].includes('ZYNK_CREATE') ? 'create' : 'modify',
          filePath,
          code: rawCode,
        },
      });
    }
  }

  for (const m of norm.matchAll(new RegExp(RX_FENCED_PATCH.source, RX_FENCED_PATCH.flags))) {
    const filePath = (m[1] || m[2])?.trim() || undefined;
    const rawCode = (m[3] ?? '')
      .replace(/<<<END_ZYNK_PATCH>{1,3}[\s\S]*$/i, '')
      .replace(/```\s*$/, '')
      .trim();
    if (rawCode && !entries.some((e) => e.item.code === rawCode)) {
      entries.push({
        index: m.index ?? 0,
        item: { action: 'modify', filePath, code: rawCode },
      });
    }
  }

  for (const m of norm.matchAll(new RegExp(RX_EDIT_TAG.source, RX_EDIT_TAG.flags))) {
    const hunks = parseEditHunks(m[2] ?? '');
    if (hunks.length > 0) {
      entries.push({
        index: m.index ?? 0,
        item: {
          action: 'modify',
          filePath: m[1]?.trim() || undefined,
          hunks,
        },
      });
    }
  }

  for (const m of norm.matchAll(new RegExp(RX_FENCED_EDIT.source, RX_FENCED_EDIT.flags))) {
    const hunks = parseEditHunks((m[2] ?? '').replace(/<<<END_ZYNK_EDIT>{1,3}[\s\S]*$/i, ''));
    if (hunks.length > 0) {
      entries.push({
        index: m.index ?? 0,
        item: {
          action: 'modify',
          filePath: m[1]?.trim() || undefined,
          hunks,
        },
      });
    }
  }

  for (const m of norm.matchAll(new RegExp(RX_DELETE_TAG.source, RX_DELETE_TAG.flags))) {
    const filePath = m[1]?.trim();
    if (filePath) {
      entries.push({
        index: m.index ?? 0,
        item: { action: 'delete', filePath },
      });
    }
  }

  for (const m of norm.matchAll(new RegExp(RX_MOVE_TAG.source, RX_MOVE_TAG.flags))) {
    const from = m[1]?.trim();
    const to = m[2]?.trim();
    if (from && to) {
      entries.push({
        index: m.index ?? 0,
        item: { action: 'move', filePath: from, moveToPath: to },
      });
    }
  }

  return entries.sort((a, b) => a.index - b.index).map((e) => e.item);
}

/**
 * Strips model reasoning tags, special control tokens, and invisible Unicode noise.
 */
export function sanitizeRawModelOutput(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '')
    .replace(/<reasoning>[\s\S]*?(?:<\/reasoning>|$)/gi, '')
    .replace(/<analysis>[\s\S]*?(?:<\/analysis>|$)/gi, '')
    .replace(/<\|start_header_id\|>[^<\n]*<\|end_header_id\|>\s*/gi, '')
    .replace(/<\|im_start\|>(?:system|user|assistant)\s*/gi, '')
    .replace(/<\|[^|\n>]+\|>/g, '')
    .replace(/[\u200B-\u200D\uFEFF\uFFFD\0]/g, '')
    .trim();
}

export function hasUnclosedPatchDirective(raw: string): boolean {
  const opens = (raw.match(/<<<ZYNK_(?:PATCH|CREATE|EDIT)\b/gi) ?? []).length;
  const closes = (raw.match(/<<<END_ZYNK_(?:PATCH|CREATE|EDIT)>{1,3}/gi) ?? []).length;
  return opens > closes;
}

export function stripZynkDirectivesFromText(text: string): string {
  return normalizeEol(text)
    .replace(new RegExp(RX_FULL_TAG.source, RX_FULL_TAG.flags), '')
    .replace(new RegExp(RX_FENCED_PATCH.source, RX_FENCED_PATCH.flags), '')
    .replace(new RegExp(RX_EDIT_TAG.source, RX_EDIT_TAG.flags), '')
    .replace(new RegExp(RX_FENCED_EDIT.source, RX_FENCED_EDIT.flags), '')
    .replace(new RegExp(RX_DELETE_TAG.source, RX_DELETE_TAG.flags), '')
    .replace(new RegExp(RX_MOVE_TAG.source, RX_MOVE_TAG.flags), '')
    .replace(/<<<(?:END_)?ZYNK_[A-Z_]+(?:\s+[^>]*)?>{1,3}/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractProposedPatch(text: string): string | undefined {
  return extractProposedPatches(text).find((p) => p.code)?.code;
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  signal?: AbortSignal,
  retries = 2
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal });
      if (res.status !== 429 && res.status < 500) {
        return res;
      }
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (signal?.aborted) throw new Error('Solicitud cancelada por el usuario');
      lastErr = err;
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export const AI_PROVIDER_DEFAULTS: Record<
  AiTutorConfig['provider'],
  { baseUrl: string; model: string }
> = {
  none: { baseUrl: '', model: '' },
  ollama: { baseUrl: 'http://localhost:11434', model: 'qwen2.5-coder:7b' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com', model: 'gemini-2.5-flash' },
  github_models: { baseUrl: 'https://models.inference.ai.azure.com', model: 'gpt-4o-mini' },
  claude: { baseUrl: 'https://api.anthropic.com', model: 'claude-3-5-sonnet-latest' },
  openai_compatible: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
};

export const GROQ_RECOMMENDED_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
];

const DEPRECATED_GROQ_MODEL_MAP: Record<string, string> = {
  'llama-3.3-70b-versatile': 'openai/gpt-oss-120b',
  'llama3-70b-8192': 'openai/gpt-oss-120b',
  'qwen/qwen3-32b': 'openai/gpt-oss-120b',
  'llama-3.1-8b-instant': 'openai/gpt-oss-20b',
  'llama3-8b-8192': 'openai/gpt-oss-20b',
};

export function normalizeProviderBaseUrl(
  provider: AiTutorConfig['provider'],
  rawUrl?: string
): string {
  const def = AI_PROVIDER_DEFAULTS[provider]?.baseUrl ?? '';
  let base = (rawUrl ?? '').trim().replace(/\/+$/, '');
  base = base.replace(/\/(chat\/completions|models|api\/chat|api\/tags)$/i, '');

  if (provider === 'none') return '';
  if (provider === 'groq') {
    if (!base || /localhost|127\.0\.0\.1|generativelanguage|anthropic|openai\.com|azure/i.test(base) || !/groq\.com/i.test(base)) {
      return AI_PROVIDER_DEFAULTS.groq.baseUrl;
    }
    if (/^https?:\/\/api\.groq\.com$/i.test(base)) {
      return 'https://api.groq.com/openai/v1';
    }
    if (/^https?:\/\/api\.groq\.com\/openai$/i.test(base)) {
      return 'https://api.groq.com/openai/v1';
    }
    return base;
  }
  if (provider === 'github_models') {
    if (!base || /localhost|127\.0\.0\.1|groq\.com|generativelanguage|anthropic|openai\.com/i.test(base)) {
      return AI_PROVIDER_DEFAULTS.github_models.baseUrl;
    }
    return base;
  }
  if (provider === 'ollama') {
    if (!base || /groq\.com|openai\.com|generativelanguage|anthropic|azure/i.test(base)) {
      return AI_PROVIDER_DEFAULTS.ollama.baseUrl;
    }
    return base;
  }
  if (provider === 'gemini') return AI_PROVIDER_DEFAULTS.gemini.baseUrl;
  if (provider === 'claude') return AI_PROVIDER_DEFAULTS.claude.baseUrl;

  if (!base || /^https?:\/\/(localhost|127\.0\.0\.1):11434$/i.test(base)) {
    return def;
  }
  return base;
}

export function sanitizeAiConfig(cfg: AiTutorConfig): AiTutorConfig {
  const def = AI_PROVIDER_DEFAULTS[cfg.provider] ?? AI_PROVIDER_DEFAULTS.none;
  let model = (cfg.model ?? '').trim() || def.model;
  if (cfg.provider === 'groq' && DEPRECATED_GROQ_MODEL_MAP[model]) {
    model = DEPRECATED_GROQ_MODEL_MAP[model];
  }
  return {
    provider: cfg.provider,
    baseUrl: normalizeProviderBaseUrl(cfg.provider, cfg.baseUrl),
    model,
    apiKey: (cfg.apiKey ?? '').trim(),
  };
}

export async function detectProviderModels(
  rawConfig: AiTutorConfig,
  githubPatFallback?: string | null
): Promise<string[]> {
  const config = sanitizeAiConfig(rawConfig);
  if (config.provider === 'ollama') {
    return detectOllamaModels(config.baseUrl);
  }
  const key =
    config.apiKey || (config.provider === 'github_models' ? githubPatFallback?.trim() || '' : '');
  if (!key || !['groq', 'github_models', 'openai_compatible'].includes(config.provider)) {
    return [];
  }
  try {
    const base = normalizeProviderBaseUrl(config.provider, config.baseUrl);
    const res = await fetch(`${base}/models`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: { id: string; active?: boolean }[] };
    const chatIds = (data.data ?? [])
      .filter((m) => m.active !== false && m.id && !/whisper|tts|orpheus|guard|safeguard|embed/i.test(m.id))
      .map((m) => m.id);
    const priority = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
    return chatIds.sort((a, b) => {
      const ia = priority.indexOf(a);
      const ib = priority.indexOf(b);
      if (ia !== -1 || ib !== -1) {
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      }
      return a.localeCompare(b);
    });
  } catch {
    return [];
  }
}

async function readHttpErrorDetail(res: Response): Promise<string> {
  try {
    const text = (await res.text()).trim();
    if (!text) return '';
    try {
      const json = JSON.parse(text) as {
        error?: { message?: string; code?: string };
        message?: string;
        detail?: string;
      };
      const msg = json.error?.message || json.message || json.detail || text;
      const code = json.error?.code ? `[${json.error.code}] ` : '';
      return `${code}${msg}`.slice(0, 180);
    } catch {
      return text.slice(0, 180);
    }
  } catch {
    return '';
  }
}

export async function detectOllamaModels(baseUrl = 'http://localhost:11434'): Promise<string[]> {
  try {
    const base = normalizeProviderBaseUrl('ollama', baseUrl);
    const res = await fetch(`${base}/api/tags`);
    if (!res.ok) return [];
    const data = (await res.json()) as { models?: { name: string }[] };
    return (data.models ?? []).map((m) => m.name).filter(Boolean);
  } catch {
    return [];
  }
}

export async function runUnifiedAi(params: {
  mode: 'tutor' | 'agent';
  config: AiTutorConfig;
  githubPatFallback?: string | null;
  filename: string;
  code: string;
  lastError?: string;
  missionSummary?: string;
  workspacePaths?: string[];
  attachedFiles?: { name: string; content: string }[];
  images?: AiImageAttachment[];
  activeSkills?: DiscoveredSkill[];
  history?: { role: 'user' | 'assistant'; content: string }[];
  question: string;
  signal?: AbortSignal;
}): Promise<AiChatMessage> {
  const {
    config: rawConfig,
    githubPatFallback,
    mode,
    filename,
    code,
    lastError,
    missionSummary,
    workspacePaths,
    attachedFiles,
    images = [],
    activeSkills,
    history = [],
    question,
    signal,
  } = params;
  const config = sanitizeAiConfig(rawConfig);

  if (config.provider === 'none') {
    throw new Error('Configura primero una IA (Groq gratis, Gemini gratis, GitHub Models u Ollama) en Ajustes (Ctrl+,).');
  }

  // Zero-trust guard against accidentally sending .env secrets
  if (
    filename.toLowerCase().includes('.env') ||
    attachedFiles?.some((f) => f.name.toLowerCase().includes('.env'))
  ) {
    throw new Error('Por seguridad, ZynkIDE bloquea el envío de archivos .env a proveedores externos.');
  }

  const skillsBlock =
    activeSkills && activeSkills.length > 0
      ? `\nSkills activas:\n${activeSkills.map((s) => `- ${s.name}: ${s.preview}`).join('\n')}`
      : '';

  const treeBlock =
    workspacePaths && workspacePaths.length > 0
      ? `Archivos del proyecto (${workspacePaths.length}): ${workspacePaths.slice(0, 35).join(', ')}\n`
      : '';

  const extraFilesBlock =
    attachedFiles && attachedFiles.length > 0
      ? `\nArchivos adicionales adjuntos:\n${attachedFiles
          .map((f) => `--- ${f.name} ---\n\`\`\`\n${f.content.slice(0, 4500)}\n\`\`\``)
          .join('\n')}\n`
      : '';

  const compactHistory = history
    .slice(-6)
    .map((h) => ({
      role: h.role,
      content: h.content.slice(0, 1200),
    }))
    .filter((h) => h.content.trim().length > 0);

  const systemPrompt = (mode === 'tutor' ? TUTOR_SYSTEM : AGENT_SYSTEM) + skillsBlock;
  const userPrompt = `Archivo activo: ${filename}
${treeBlock}${missionSummary ? `Contexto de misión: ${missionSummary}\n` : ''}Código actual:
\`\`\`
${code.slice(0, 8000)}
\`\`\`
${extraFilesBlock}${lastError ? `Última salida/error: ${lastError.slice(0, 1200)}\n` : ''}Petición: ${question}`;

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let rawReply = '';
  let usedModel = config.model;
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;
  let finishReason: string | undefined;
  let rateLimitRemainingRequests: string | undefined;
  let rateLimitRemainingTokens: string | undefined;

  if (config.provider === 'ollama') {
    const base = normalizeProviderBaseUrl('ollama', config.baseUrl);
    const res = await fetchWithRetry(
      `${base}/api/chat`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.model || 'qwen2.5-coder:7b',
          stream: false,
          messages: [
            { role: 'system', content: systemPrompt },
            ...compactHistory,
            {
              role: 'user',
              content: userPrompt,
              ...(images.length > 0 ? { images: images.map((img) => img.dataBase64) } : {}),
            },
          ],
        }),
      },
      signal
    );
    if (!res.ok) {
      const detail = await readHttpErrorDetail(res);
      throw new Error(`Ollama respondió HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = (await res.json()) as {
      message?: { content?: string };
      done_reason?: string;
      prompt_eval_count?: number;
      eval_count?: number;
    };
    rawReply = data.message?.content?.trim() || 'Sin respuesta';
    finishReason = data.done_reason;
    promptTokens = data.prompt_eval_count ?? 0;
    completionTokens = data.eval_count ?? 0;
    totalTokens = promptTokens + completionTokens;
  } else if (config.provider === 'gemini') {
    if (!config.apiKey) throw new Error('Falta tu API Key de Gemini en Ajustes.');
    const model = config.model || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
    const parts: unknown[] = [
      { text: userPrompt },
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType,
          data: img.dataBase64,
        },
      })),
    ];
    const contents = [
      ...compactHistory.map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.content }],
      })),
      { role: 'user', parts },
    ];
    const res = await fetchWithRetry(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
        }),
      },
      signal
    );
    if (!res.ok) {
      const detail = await readHttpErrorDetail(res);
      throw new Error(`Gemini respondió HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
    };
    rawReply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Sin respuesta';
    finishReason = data.candidates?.[0]?.finishReason;
    promptTokens = data.usageMetadata?.promptTokenCount ?? 0;
    completionTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
    totalTokens = data.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens;
  } else if (config.provider === 'claude') {
    if (!config.apiKey) throw new Error('Falta tu API Key de Anthropic Claude en Ajustes.');
    const contentBlocks: unknown[] = [
      ...images.map((img) => ({
        type: 'image',
        source: {
          type: 'base64',
          media_type: img.mimeType,
          data: img.dataBase64,
        },
      })),
      { type: 'text', text: userPrompt },
    ];
    const res = await fetchWithRetry(
      'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: config.model || 'claude-3-5-sonnet-latest',
          max_tokens: 4096,
          system: systemPrompt,
          messages: [...compactHistory, { role: 'user', content: contentBlocks }],
        }),
      },
      signal
    );
    if (!res.ok) {
      const detail = await readHttpErrorDetail(res);
      throw new Error(`Claude respondió HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = (await res.json()) as {
      content?: { text?: string }[];
      stop_reason?: string;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    rawReply = data.content?.[0]?.text?.trim() || 'Sin respuesta';
    finishReason = data.stop_reason;
    promptTokens = data.usage?.input_tokens ?? 0;
    completionTokens = data.usage?.output_tokens ?? 0;
    totalTokens = promptTokens + completionTokens;
  } else {
    const preset = AI_PROVIDER_DEFAULTS[config.provider] ?? AI_PROVIDER_DEFAULTS.openai_compatible;
    const effectiveKey =
      config.apiKey || (config.provider === 'github_models' ? githubPatFallback?.trim() || '' : '');
    if (!effectiveKey) {
      throw new Error(
        config.provider === 'github_models'
          ? 'Falta el Token de GitHub (conecta GitHub PAT en Ajustes o pega un token aquí).'
          : 'Falta tu API Key en Ajustes (Ctrl+,).'
      );
    }
    const base = normalizeProviderBaseUrl(config.provider, config.baseUrl);
    const endpoint = `${base}/chat/completions`;
    let activeModel = config.model || preset.model;
    const userContent: unknown =
      images.length > 0 && config.provider !== 'groq'
        ? [
            { type: 'text', text: userPrompt },
            ...images.map((img) => ({
              type: 'image_url',
              image_url: { url: `data:${img.mimeType};base64,${img.dataBase64}` },
            })),
          ]
        : userPrompt;

    const sendChat = (modelName: string) =>
      fetchWithRetry(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${effectiveKey}`,
          },
          body: JSON.stringify({
            model: modelName,
            temperature: 0.2,
            max_tokens: 4096,
            messages: [
              { role: 'system', content: systemPrompt },
              ...compactHistory,
              { role: 'user', content: userContent },
            ],
          }),
        },
        signal
      );

    let res = await sendChat(activeModel);
    if (res.status === 404) {
      const available = await detectProviderModels(config, githubPatFallback);
      const fallbackModel = available.find((m) => m !== activeModel);
      if (fallbackModel) {
        activeModel = fallbackModel;
        res = await sendChat(activeModel);
      }
    }
    if (!res.ok) {
      const detail = await readHttpErrorDetail(res);
      throw new Error(
        `Proveedor IA (${config.provider}) respondió HTTP ${res.status} en ${endpoint} con modelo "${activeModel}"${detail ? `: ${detail}` : ''}`
      );
    }
    usedModel = activeModel;
    rateLimitRemainingRequests = res.headers.get('x-ratelimit-remaining-requests') ?? undefined;
    rateLimitRemainingTokens = res.headers.get('x-ratelimit-remaining-tokens') ?? undefined;
    const data = (await res.json()) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    rawReply = data.choices?.[0]?.message?.content?.trim() || 'Sin respuesta';
    finishReason = data.choices?.[0]?.finish_reason;
    promptTokens = data.usage?.prompt_tokens ?? 0;
    completionTokens = data.usage?.completion_tokens ?? 0;
    totalTokens = data.usage?.total_tokens ?? promptTokens + completionTokens;
  }

  const sanitized = sanitizeRawModelOutput(rawReply);
  const hitLimit =
    finishReason === 'length' || finishReason === 'MAX_TOKENS' || finishReason === 'max_tokens';
  const unclosedPatch = mode === 'agent' && hasUnclosedPatchDirective(sanitized);
  const truncated = hitLimit && unclosedPatch;

  const proposedPatches = mode === 'agent' && !truncated ? extractProposedPatches(sanitized) : [];
  const proposedCode = proposedPatches.find((p) => p.code)?.code;
  const cleanText = mode === 'agent' ? stripZynkDirectivesFromText(sanitized) : sanitized;
  const durationMs = Math.max(
    1,
    Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
  );
  if (totalTokens === 0) {
    promptTokens = Math.ceil((systemPrompt.length + userPrompt.length) / 4);
    completionTokens = Math.ceil(rawReply.length / 4);
    totalTokens = promptTokens + completionTokens;
  }

  const truncWarning = truncated
    ? '\n\n> ⚠️ **Respuesta cortada por límite de tokens del modelo.** No se aplicó el cambio parcial para evitar romper el archivo; pídele que edite por secciones o elija otro modelo.'
    : '';

  return {
    role: 'assistant',
    content:
      (cleanText ||
        (proposedPatches.length > 0
          ? `He preparado ${proposedPatches.length === 1 ? 'un cambio aplicable' : `${proposedPatches.length} cambios aplicables`}. Revísalos en el editor o arriba del cuadro de texto.`
          : sanitized)) + truncWarning,
    proposedCode,
    proposedPatches: proposedPatches.length > 0 ? proposedPatches : undefined,
    resolvedModel: usedModel || undefined,
    truncated,
    timestamp: Date.now(),
    usage: {
      provider: config.provider,
      model: usedModel || config.model,
      promptTokens,
      completionTokens,
      totalTokens,
      durationMs,
      finishReason,
      rateLimitRemainingRequests,
      rateLimitRemainingTokens,
    },
  };
}

export async function testAiConnection(
  rawConfig: AiTutorConfig,
  githubPatFallback?: string | null
): Promise<{ endpoint: string; model: string; reply: string }> {
  const clean = sanitizeAiConfig(rawConfig);
  if (clean.provider === 'none') {
    throw new Error('Selecciona primero un proveedor IA.');
  }
  const msg = await runUnifiedAi({
    mode: 'tutor',
    config: clean,
    githubPatFallback,
    filename: 'ping.ts',
    code: '// ZynkIDE connection check',
    question: 'Responde solo con: OK',
  });
  return {
    endpoint: clean.baseUrl || AI_PROVIDER_DEFAULTS[clean.provider].baseUrl,
    model: msg.resolvedModel || clean.model || AI_PROVIDER_DEFAULTS[clean.provider].model,
    reply: msg.content,
  };
}

export interface ProjectAiChatStore {
  threads: AiChatThread[];
  activeThreadId: string;
}

export function createDefaultChatThread(index = 1): AiChatThread {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: index === 1 ? 'Chat principal' : `Chat ${index}`,
    updatedAt: Date.now(),
    messages: [],
  };
}

export function buildThreadTitle(firstPrompt: string, fallback = 'Chat'): string {
  const firstLine = (firstPrompt || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean);
  if (!firstLine) return fallback;
  const normalized = firstLine.replace(/\s+/g, ' ');
  return normalized.length > 34 ? `${normalized.slice(0, 33).trimEnd()}…` : normalized;
}

export function parseProjectAiChatStore(raw: string | undefined | null): ProjectAiChatStore {
  const makeFresh = (): ProjectAiChatStore => {
    const def = createDefaultChatThread(1);
    return { threads: [def], activeThreadId: def.id };
  };
  if (!raw) return makeFresh();
  try {
    const parsed = JSON.parse(raw) as unknown;
    // Migration path for legacy v0.7.0 flat AiChatMessage[] storage
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return makeFresh();
      const firstUser = parsed.find(
        (m): m is AiChatMessage =>
          Boolean(m && typeof m === 'object' && (m as AiChatMessage).role === 'user')
      );
      const migrated: AiChatThread = {
        id: 'chat-legacy',
        title: buildThreadTitle(firstUser?.content ?? '', 'Chat principal'),
        updatedAt: Date.now(),
        messages: parsed as AiChatMessage[],
      };
      return { threads: [migrated], activeThreadId: migrated.id };
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as Partial<ProjectAiChatStore>).threads)
    ) {
      const candidate = parsed as Partial<ProjectAiChatStore>;
      const validThreads = (candidate.threads ?? [])
        .filter((t): t is AiChatThread => Boolean(t && typeof t.id === 'string'))
        .map((t, idx) => ({
          id: t.id,
          title: (t.title || '').trim() || `Chat ${idx + 1}`,
          updatedAt: typeof t.updatedAt === 'number' ? t.updatedAt : Date.now(),
          messages: Array.isArray(t.messages) ? t.messages : [],
        }));
      if (validThreads.length === 0) return makeFresh();
      const activeId = validThreads.some((t) => t.id === candidate.activeThreadId)
        ? (candidate.activeThreadId as string)
        : validThreads[0].id;
      return { threads: validThreads, activeThreadId: activeId };
    }
  } catch {
    // Fallback below on malformed JSON
  }
  return makeFresh();
}

export function serializeProjectAiChatStore(chatStore: ProjectAiChatStore): string {
  const safeThreads = (chatStore.threads ?? []).slice(-15).map((t) => ({
    id: t.id,
    title: t.title,
    updatedAt: t.updatedAt,
    messages: (t.messages ?? []).slice(-30).map((m) => ({
      role: m.role,
      content: m.content,
      attachedNames: m.attachedNames,
      resolvedModel: m.resolvedModel,
      truncated: m.truncated,
      timestamp: m.timestamp,
      usage: m.usage,
    })),
  }));
  const activeThreadId = safeThreads.some((t) => t.id === chatStore.activeThreadId)
    ? chatStore.activeThreadId
    : safeThreads[0]?.id ?? '';
  return JSON.stringify({ threads: safeThreads, activeThreadId });
}
