import type { AiImageAttachment, AiTutorConfig, DiscoveredSkill } from '@zynkide/shared';

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
  imagePreviews?: string[];
  attachedNames?: string[];
  proposedCode?: string;
}

const TUTOR_SYSTEM = `Eres el Tutor Socrático de ZynkIDE.
Reglas:
1. Responde en español conciso (máx 4-5 líneas).
2. NUNCA regales el código completo de la solución.
3. Da pistas conceptuales basadas en el código, imágenes o error del alumno.`;

const AGENT_SYSTEM = `Eres Zynk Agent, un asistente de ingeniería integrado en ZynkIDE.
Reglas:
1. Responde en español claro y directo.
2. Analiza el archivo activo, los archivos adjuntos y las capturas de pantalla si las hay.
3. Si el usuario pide modificar o arreglar el archivo activo, explica brevemente el cambio y devuelve el archivo COMPLETO actualizado dentro de estos delimitadores exactos:
<<<ZYNK_PATCH>>>
...código completo...
<<<END_ZYNK_PATCH>>>
4. Si solo pregunta algo conceptual, responde sin emitir el bloque ZYNK_PATCH.`;

export function extractProposedPatch(text: string): string | undefined {
  const match = text.match(/<<<ZYNK_PATCH>>>\s*([\s\S]*?)\s*<<<END_ZYNK_PATCH>>>/);
  if (!match) return undefined;
  return match[1].replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '').trim();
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

export async function detectOllamaModels(baseUrl = 'http://localhost:11434'): Promise<string[]> {
  try {
    const base = baseUrl.replace(/\/+$/, '');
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
    config,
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

  if (config.provider === 'ollama') {
    const base = (config.baseUrl || 'http://localhost:11434').replace(/\/+$/, '');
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
    if (!res.ok) throw new Error(`Ollama respondió HTTP ${res.status}`);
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
    if (!res.ok) throw new Error(`Gemini respondió HTTP ${res.status}`);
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
    if (!res.ok) throw new Error(`Claude respondió HTTP ${res.status}`);
    const data = (await res.json()) as { content?: { text?: string }[] };
    rawReply = data.content?.[0]?.text?.trim() || 'Sin respuesta';
  } else {
    const presetConfig: Record<string, { baseUrl: string; model: string }> = {
      groq: {
        baseUrl: 'https://api.groq.com/openai/v1',
        model: 'llama-3.3-70b-versatile',
      },
      github_models: {
        baseUrl: 'https://models.inference.ai.azure.com',
        model: 'gpt-4o-mini',
      },
      openai_compatible: {
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
      },
    };
    const preset = presetConfig[config.provider] ?? presetConfig.openai_compatible;
    const effectiveKey =
      config.apiKey.trim() || (config.provider === 'github_models' ? githubPatFallback?.trim() || '' : '');
    if (!effectiveKey) {
      throw new Error(
        config.provider === 'github_models'
          ? 'Falta el Token de GitHub (conecta GitHub PAT en Ajustes o pega un token aquí).'
          : 'Falta tu API Key en Ajustes (Ctrl+,).'
      );
    }
    const base = (config.baseUrl || preset.baseUrl).replace(/\/+$/, '');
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

    const res = await fetchWithRetry(
      `${base}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${effectiveKey}`,
        },
        body: JSON.stringify({
          model: config.model || preset.model,
          temperature: 0.25,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userContent },
          ],
        }),
      },
      signal
    );
    if (!res.ok) throw new Error(`Proveedor IA (${config.provider}) respondió HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    rawReply = data.choices?.[0]?.message?.content?.trim() || 'Sin respuesta';
  }

  const proposedCode = mode === 'agent' ? extractProposedPatch(rawReply) : undefined;
  const cleanText = rawReply
    .replace(/<<<ZYNK_PATCH>>>[\s\S]*?<<<END_ZYNK_PATCH>>>/, '')
    .trim();

  return {
    role: 'assistant',
    content: cleanText || (proposedCode ? 'He preparado una propuesta de cambios. Revísala en el Diff.' : rawReply),
    proposedCode,
  };
}
