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

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
  imagePreviews?: string[];
  attachedNames?: string[];
  proposedCode?: string;
  proposedPatches?: ProposedAiPatchItem[];
  resolvedModel?: string;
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

  const systemPrompt = (mode === 'tutor' ? TUTOR_SYSTEM : AGENT_SYSTEM) + skillsBlock;
  const userPrompt = `Archivo activo: ${filename}
${treeBlock}${missionSummary ? `Contexto de misión: ${missionSummary}\n` : ''}Código actual:
\`\`\`
${code.slice(0, 8000)}
\`\`\`
${extraFilesBlock}${lastError ? `Última salida/error: ${lastError.slice(0, 1200)}\n` : ''}Petición: ${question}`;

  let rawReply = '';
  let usedModel = config.model;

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
    const data = (await res.json()) as { message?: { content?: string } };
    rawReply = data.message?.content?.trim() || 'Sin respuesta';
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
    const res = await fetchWithRetry(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts }],
        }),
      },
      signal
    );
    if (!res.ok) {
      const detail = await readHttpErrorDetail(res);
      throw new Error(`Gemini respondió HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    rawReply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Sin respuesta';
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
          max_tokens: 2048,
          system: systemPrompt,
          messages: [{ role: 'user', content: contentBlocks }],
        }),
      },
      signal
    );
    if (!res.ok) {
      const detail = await readHttpErrorDetail(res);
      throw new Error(`Claude respondió HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = (await res.json()) as { content?: { text?: string }[] };
    rawReply = data.content?.[0]?.text?.trim() || 'Sin respuesta';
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
            temperature: 0.25,
            messages: [
              { role: 'system', content: systemPrompt },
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
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    rawReply = data.choices?.[0]?.message?.content?.trim() || 'Sin respuesta';
  }

  const proposedPatches = mode === 'agent' ? extractProposedPatches(rawReply) : [];
  const proposedCode = proposedPatches.find((p) => p.code)?.code;
  const cleanText = mode === 'agent' ? stripZynkDirectivesFromText(rawReply) : rawReply;

  return {
    role: 'assistant',
    content:
      cleanText ||
      (proposedPatches.length > 0
        ? `He preparado ${proposedPatches.length === 1 ? 'un cambio aplicable' : `${proposedPatches.length} cambios aplicables`}. Revísalos arriba del cuadro de texto y pulsa Aceptar o Rechazar.`
        : rawReply),
    proposedCode,
    proposedPatches: proposedPatches.length > 0 ? proposedPatches : undefined,
    resolvedModel: usedModel || undefined,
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
