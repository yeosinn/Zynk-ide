import type { AiImageAttachment, AiTutorConfig, DiscoveredSkill } from '@zynkide/shared';

export interface ProposedAiPatchItem {
  filePath?: string;
  code: string;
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
3. SIEMPRE que el usuario pida modificar, corregir, cambiar, refactorizar, mejorar o proponer un diff/arreglo en un archivo, explica brevemente los cambios y DEBES devolver cada archivo COMPLETO actualizado dentro de estos delimitadores exactos (sin abreviar con "// ..."):
<<<ZYNK_PATCH file="ruta/relativa/del/archivo.ts">>>
...código completo del archivo...
<<<END_ZYNK_PATCH>>>
(Si editas varios archivos relacionados a la vez, emite un bloque <<<ZYNK_PATCH file="...">>> ... <<<END_ZYNK_PATCH>>> por cada archivo modificado).
4. No entregues solo un \`\`\`diff parcial cuando te pidan cambios aplicables: entrega los archivos completos en <<<ZYNK_PATCH>>> para que el usuario pueda Aceptar o Rechazar con 1 clic.
5. Si el usuario solo hace una pregunta conceptual o de explicación, responde sin emitir ZYNK_PATCH.`;

export function extractProposedPatches(text: string): ProposedAiPatchItem[] {
  const patches: ProposedAiPatchItem[] = [];
  const regex =
    /<<<ZYNK_PATCH(?:\s+file=["']([^"']+)["'])?\s*>>>\s*([\s\S]*?)\s*(?:<<<END_ZYNK_PATCH>>>|$)/g;
  for (const m of text.matchAll(regex)) {
    const filePath = m[1]?.trim() || undefined;
    const rawCode = (m[2] ?? '')
      .replace(/^```[a-zA-Z0-9_-]*\r?\n/, '')
      .replace(/\r?\n```$/, '')
      .trim();
    if (rawCode) {
      patches.push({ filePath, code: rawCode });
    }
  }
  return patches;
}

export function extractProposedPatch(text: string): string | undefined {
  return extractProposedPatches(text)[0]?.code;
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
  const proposedCode = proposedPatches[0]?.code;
  const cleanText = rawReply
    .replace(/<<<ZYNK_PATCH(?:\s+file=["'][^"']+["'])?\s*>>>[\s\S]*?(?:<<<END_ZYNK_PATCH>>>|$)/g, '')
    .trim();

  return {
    role: 'assistant',
    content:
      cleanText ||
      (proposedPatches.length > 0
        ? `He preparado ${proposedPatches.length === 1 ? 'un cambio aplicable' : `${proposedPatches.length} archivos modificados`}. Revísalos y pulsa Aceptar o Rechazar.`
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
