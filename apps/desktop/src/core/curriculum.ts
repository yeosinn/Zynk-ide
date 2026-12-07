import type {
  FlowEdgeDef,
  FlowNodeDef,
  MissionDefinition,
  MissionTestCase,
  TrackSummary,
} from '@zynkide/shared';

export const INITIAL_TRACKS: TrackSummary[] = [
  {
    id: 'logic-visual',
    order: 0,
    title: 'Lógica Visual',
    subtitle: 'Flujos visuales ↔ código real: variables, condiciones y pipelines',
    totalMissions: 3,
    completedMissions: 0,
  },
  {
    id: 'js-ts-moderno',
    order: 1,
    title: 'JS / TS Moderno',
    subtitle: 'Tipos, control de flujo, arrays, asincronía y auditoría de código',
    totalMissions: 6,
    completedMissions: 0,
  },
  {
    id: 'web-apis-datos',
    order: 2,
    title: 'Web, APIs y Datos',
    subtitle: 'JSON seguro, routing HTTP y reintentos resilientes de fetch',
    totalMissions: 3,
    completedMissions: 0,
  },
  {
    id: 'bots-automatizacion',
    order: 3,
    title: 'Bots y Automatización',
    subtitle: 'Routers de comandos, cooldowns y ejecución real en tu PC',
    totalMissions: 2,
    completedMissions: 0,
  },
];

export interface ExtendedMission extends MissionDefinition {
  flowNodes: FlowNodeDef[];
  flowEdges: FlowEdgeDef[];
  generatedFlowCode?: string;
  solutionFilename: string;
  testHarness: string;
  evaluateFallback: (code: string) => MissionTestCase[];
}

function buildHarness(solFile: string, checksBlock: string): string {
  return `import assert from 'node:assert/strict';
import * as mod from './${solFile}';

const results = [];
async function check(id, label, fn) {
  try {
    await fn(mod, assert);
    results.push({ id, label, passed: true });
  } catch (err) {
    results.push({
      id,
      label,
      passed: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

${checksBlock}

console.log('__ZYNK_RESULTS__:' + JSON.stringify(results));
`;
}

function linearEdges(nodes: FlowNodeDef[]): FlowEdgeDef[] {
  const edges: FlowEdgeDef[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push({ id: `e-${i}`, source: nodes[i].id, target: nodes[i + 1].id });
  }
  return edges;
}

function checkList(
  items: { id: string; label: string; ok: boolean }[]
): MissionTestCase[] {
  return items.map((i) => ({ id: i.id, label: i.label, passed: i.ok }));
}

const rawMissions: Omit<ExtendedMission, 'flowEdges'>[] = [
  // ============== TRACK 0: LOGICA VISUAL ==============
  {
    id: 'logic-01-flujo',
    trackId: 'logic-visual',
    order: 1,
    type: 'visual_logic',
    title: 'Secuencia: Entrada → Proceso → Salida',
    estimatedMinutes: 6,
    solutionFilename: 'solution.mjs',
    conceptSummaryMd:
      'Todo programa transforma datos paso a paso. Puedes usar el botón **Generar desde flujo** en el panel derecho para ver cómo cada nodo se convierte en código real.',
    files: [
      {
        name: 'solution.mjs',
        language: 'javascript',
        content: `export function calculateXp(missionsDone, bonus = 0) {
  // Cada misión vale 100 XP + bonus
  return 0;
}

console.log('XP:', calculateXp(3, 50));
`,
      },
    ],
    testsSummary: [
      { id: 'l1', label: 'calculateXp(3, 50) devuelve 350' },
      { id: 'l2', label: 'calculateXp(2) sin bonus devuelve 200' },
    ],
    hints: [
      'Multiplica `missionsDone * 100` y súmale `bonus`.',
      'Prueba el botón "Generar código" en la pestaña Flujo del panel derecho.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Entrada: missionsDone, bonus', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: 'Proceso: missionsDone * 100 + bonus', kind: 'action', x: 30, y: 110 },
      { id: 'n3', label: 'Salida: total XP', kind: 'action', x: 30, y: 200 },
    ],
    generatedFlowCode: `export function calculateXp(missionsDone, bonus = 0) {\n  const base = missionsDone * 100;\n  return base + bonus;\n}\n\nconsole.log('XP:', calculateXp(3, 50));\n`,
    testHarness: buildHarness(
      'solution.mjs',
      `
await check('l1', 'calculateXp(3, 50) devuelve 350', (m, assert) => {
  assert.equal(m.calculateXp(3, 50), 350);
});
await check('l2', 'calculateXp(2) sin bonus devuelve 200', (m, assert) => {
  assert.equal(m.calculateXp(2), 200);
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'l1', label: 'calculateXp(3, 50) devuelve 350', ok: /\*\s*100/.test(code) && /bonus/.test(code) },
        { id: 'l2', label: 'calculateXp(2) sin bonus devuelve 200', ok: /bonus\s*=\s*0/.test(code) },
      ]),
  },
  {
    id: 'logic-02-decisiones',
    trackId: 'logic-visual',
    order: 2,
    type: 'visual_logic',
    title: 'Bifurcación: Validador de Edad',
    estimatedMinutes: 8,
    solutionFilename: 'solution.mjs',
    conceptSummaryMd:
      'Un nodo de condición parte el flujo en dos caminos: verdadero o falso. Observa en el grafo cómo cada rama termina en un `return`.',
    files: [
      {
        name: 'solution.mjs',
        language: 'javascript',
        content: `export function canAccess(age) {
  // Devuelve 'Permitido' si age >= 18, en caso contrario 'Denegado'
  return '';
}
`,
      },
    ],
    testsSummary: [
      { id: 'ld1', label: "canAccess(18) devuelve 'Permitido'" },
      { id: 'ld2', label: "canAccess(15) devuelve 'Denegado'" },
    ],
    hints: ['Usa `if (age >= 18) return "Permitido";` y después `return "Denegado";`.'],
    flowNodes: [
      { id: 'n1', label: 'Entrada: age', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: '¿age >= 18?', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: "Return 'Permitido' / 'Denegado'", kind: 'action', x: 30, y: 200 },
    ],
    generatedFlowCode: `export function canAccess(age) {\n  if (age >= 18) return 'Permitido';\n  return 'Denegado';\n}\n`,
    testHarness: buildHarness(
      'solution.mjs',
      `
await check('ld1', "canAccess(18) devuelve 'Permitido'", (m, assert) => {
  assert.equal(m.canAccess(18), 'Permitido');
});
await check('ld2', "canAccess(15) devuelve 'Denegado'", (m, assert) => {
  assert.equal(m.canAccess(15), 'Denegado');
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'ld1', label: "canAccess(18) devuelve 'Permitido'", ok: /Permitido/.test(code) && />=\s*18/.test(code) },
        { id: 'ld2', label: "canAccess(15) devuelve 'Denegado'", ok: /Denegado/.test(code) },
      ]),
  },
  {
    id: 'logic-03-filtros',
    trackId: 'logic-visual',
    order: 3,
    type: 'visual_logic',
    title: 'Pipeline: Limpieza y Suma de Precios',
    estimatedMinutes: 10,
    solutionFilename: 'solution.mjs',
    conceptSummaryMd:
      'Encadenar operaciones puras sobre listas evita efectos secundarios y hace fácil seguir los datos por el flujo.',
    files: [
      {
        name: 'solution.mjs',
        language: 'javascript',
        content: `export function sumPositive(numbers) {
  // Ignora números <= 0 y devuelve la suma de los positivos
  return 0;
}
`,
      },
    ],
    testsSummary: [
      { id: 'lf1', label: 'sumPositive([10, -5, 20, 0]) === 30' },
      { id: 'lf2', label: 'sumPositive([-1, -2]) === 0' },
    ],
    hints: ['Filtra con `.filter(n => n > 0)` y suma con `.reduce((acc, n) => acc + n, 0)`.'],
    flowNodes: [
      { id: 'n1', label: 'Entrada: numbers[]', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: 'Filtro: n > 0', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: 'Reduce: acumular suma', kind: 'action', x: 30, y: 200 },
    ],
    generatedFlowCode: `export function sumPositive(numbers) {\n  return numbers.filter((n) => n > 0).reduce((acc, n) => acc + n, 0);\n}\n`,
    testHarness: buildHarness(
      'solution.mjs',
      `
await check('lf1', 'sumPositive([10, -5, 20, 0]) === 30', (m, assert) => {
  assert.equal(m.sumPositive([10, -5, 20, 0]), 30);
});
await check('lf2', 'sumPositive([-1, -2]) === 0', (m, assert) => {
  assert.equal(m.sumPositive([-1, -2]), 0);
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'lf1', label: 'sumPositive([10, -5, 20, 0]) === 30', ok: /\.filter/.test(code) && /\.reduce/.test(code) },
        { id: 'lf2', label: 'sumPositive([-1, -2]) === 0', ok: /,\s*0\s*\)/.test(code) },
      ]),
  },

  // ============== TRACK 1: JS / TS MODERNO ==============
  {
    id: 'js-01-variables',
    trackId: 'js-ts-moderno',
    order: 1,
    type: 'coding_challenge',
    title: 'Formateo y Tipos Seguros',
    estimatedMinutes: 8,
    solutionFilename: 'solution.mjs',
    conceptSummaryMd:
      'Usa `const` por defecto, template literals para construir textos limpios y valida el tipo antes de operar con números o strings.',
    predictQuestion: {
      snippet: `const a = '10';\nconst b = 5;\nconsole.log(a + b, Number(a) + b);`,
      options: ['105 15', '15 15', '105 105', 'Error'],
      answerIndex: 0,
      explanation: 'Sumar string + number concatena ("105"); convertir con Number() suma matemáticamente (15).',
    },
    files: [
      {
        name: 'solution.mjs',
        language: 'javascript',
        content: `export function formatProfile(username, level) {
  // Devuelve "@<username> · Nivel <level>"
  // Si username está vacío o level no es número >= 1, devuelve "Perfil inválido"
  return '';
}

console.log(formatProfile('jordi', 4));
`,
      },
      {
        name: 'test.spec.mjs',
        language: 'javascript',
        readOnly: true,
        content: `// 1. formatProfile('jordi', 4) -> '@jordi · Nivel 4'\n// 2. formatProfile('', 2) -> 'Perfil inválido'\n// 3. formatProfile('ana', 0) -> 'Perfil inválido'`,
      },
    ],
    testsSummary: [
      { id: 'v1', label: "Formatea '@jordi · Nivel 4' correctamente" },
      { id: 'v2', label: "Rechaza username vacío con 'Perfil inválido'" },
      { id: 'v3', label: "Rechaza nivel menor que 1 con 'Perfil inválido'" },
    ],
    hints: [
      'Verifica primero `if (!username || typeof level !== "number" || level < 1) return "Perfil inválido";`.',
      'Usa template literals: `` `@${username} · Nivel ${level}` ``.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Input: username, level', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: '!username || level < 1 ?', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: 'Return @user · Nivel N', kind: 'action', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'solution.mjs',
      `
await check('v1', "Formatea '@jordi · Nivel 4' correctamente", (m, assert) => {
  assert.equal(m.formatProfile('jordi', 4), '@jordi · Nivel 4');
});
await check('v2', "Rechaza username vacío con 'Perfil inválido'", (m, assert) => {
  assert.equal(m.formatProfile('', 2), 'Perfil inválido');
});
await check('v3', "Rechaza nivel menor que 1 con 'Perfil inválido'", (m, assert) => {
  assert.equal(m.formatProfile('ana', 0), 'Perfil inválido');
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'v1', label: "Formatea '@jordi · Nivel 4' correctamente", ok: /Nivel/.test(code) },
        { id: 'v2', label: "Rechaza username vacío con 'Perfil inválido'", ok: /Perfil inválido/.test(code) },
        { id: 'v3', label: "Rechaza nivel menor que 1 con 'Perfil inválido'", ok: /level\s*<\s*1/.test(code) },
      ]),
  },
  {
    id: 'js-02-condicionales',
    trackId: 'js-ts-moderno',
    order: 2,
    type: 'coding_challenge',
    title: 'Control de Acceso por Roles',
    estimatedMinutes: 10,
    solutionFilename: 'solution.mjs',
    conceptSummaryMd:
      'Usa comparación estricta (`===`) y **early returns** para que tu función sea plana, predecible y sin `else` encadenados.',
    predictQuestion: {
      snippet: `function evaluar(n) {\n  if (n > 10) return 'A';\n  if (n > 5) return 'B';\n  return 'C';\n}\nconsole.log(evaluar(12));`,
      options: ['A', 'B', 'A y B', 'C'],
      answerIndex: 0,
      explanation: 'Al ejecutarse el primer `return`, la función termina inmediatamente.',
    },
    files: [
      {
        name: 'solution.mjs',
        language: 'javascript',
        content: `export function getPermissions(role) {
  if (role === 'admin') return 'Todos los permisos';
  if (role === 'moderador') return 'Puede banear y silenciar';
  return 'Permisos básicos';
}

console.log('admin ->', getPermissions('admin'));
`,
      },
    ],
    testsSummary: [
      { id: 't1', label: "admin devuelve 'Todos los permisos'" },
      { id: 't2', label: "moderador devuelve 'Puede banear y silenciar'" },
      { id: 't3', label: "rol desconocido devuelve 'Permisos básicos'" },
    ],
    hints: [
      "Usa `===` para comparar `role` con `'admin'` y `'moderador'`.",
      'Con `return` dentro de cada `if`, evitas bloques `else if`.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Entrada: role', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: "role === 'admin' ?", kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: "role === 'moderador' ?", kind: 'branch', x: 30, y: 200 },
      { id: 'n4', label: 'Return string permisos', kind: 'action', x: 30, y: 290 },
    ],
    testHarness: buildHarness(
      'solution.mjs',
      `
await check('t1', "admin devuelve 'Todos los permisos'", (m, assert) => {
  assert.equal(m.getPermissions('admin'), 'Todos los permisos');
});
await check('t2', "moderador devuelve 'Puede banear y silenciar'", (m, assert) => {
  assert.equal(m.getPermissions('moderador'), 'Puede banear y silenciar');
});
await check('t3', "rol desconocido devuelve 'Permisos básicos'", (m, assert) => {
  assert.equal(m.getPermissions('invitado'), 'Permisos básicos');
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 't1', label: "admin devuelve 'Todos los permisos'", ok: /Todos los permisos/.test(code) },
        { id: 't2', label: "moderador devuelve 'Puede banear y silenciar'", ok: /Puede banear y silenciar/.test(code) },
        { id: 't3', label: "rol desconocido devuelve 'Permisos básicos'", ok: /Permisos básicos/.test(code) },
      ]),
  },
  {
    id: 'js-03-arrays',
    trackId: 'js-ts-moderno',
    order: 3,
    type: 'coding_challenge',
    title: 'Pipeline de Arrays (filter + map)',
    estimatedMinutes: 12,
    solutionFilename: 'solution.mjs',
    conceptSummaryMd:
      'En lugar de bucles `for` imperativos con arrays temporales, encadena `.filter()` y `.map()` sin mutar el array original.',
    files: [
      {
        name: 'solution.mjs',
        language: 'javascript',
        content: `export function getOnlineUsernames(users) {
  // Devuelve un array con los usernames en minúsculas de usuarios con online === true
  return [];
}

console.log(getOnlineUsernames([{ username: 'Jordi', online: true }]));
`,
      },
    ],
    testsSummary: [
      { id: 'ar1', label: 'Filtra solo usuarios con online === true' },
      { id: 'ar2', label: 'Devuelve los usernames en minúsculas' },
      { id: 'ar3', label: 'Devuelve [] si no hay nadie conectado' },
    ],
    hints: [
      'Usa `users.filter((u) => u.online)`.',
      'Encadena `.map((u) => u.username.toLowerCase())`.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Input: users[]', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: '.filter(u => u.online)', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: '.map(username.toLowerCase)', kind: 'action', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'solution.mjs',
      `
await check('ar1', 'Filtra solo usuarios con online === true', (m, assert) => {
  assert.equal(m.getOnlineUsernames([{ username: 'A', online: true }, { username: 'B', online: false }]).length, 1);
});
await check('ar2', 'Devuelve los usernames en minúsculas', (m, assert) => {
  assert.deepEqual(m.getOnlineUsernames([{ username: 'Jordi', online: true }, { username: 'SARA', online: true }]), ['jordi', 'sara']);
});
await check('ar3', 'Devuelve [] si no hay nadie conectado', (m, assert) => {
  assert.deepEqual(m.getOnlineUsernames([{ username: 'A', online: false }]), []);
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'ar1', label: 'Filtra solo usuarios con online === true', ok: /\.filter/.test(code) },
        { id: 'ar2', label: 'Devuelve los usernames en minúsculas', ok: /toLowerCase/.test(code) },
        { id: 'ar3', label: 'Devuelve [] si no hay nadie conectado', ok: /\.filter/.test(code) },
      ]),
  },
  {
    id: 'js-04-objetos',
    trackId: 'js-ts-moderno',
    order: 4,
    type: 'coding_challenge',
    title: 'Configuración Inmutable con Defaults',
    estimatedMinutes: 10,
    solutionFilename: 'solution.mjs',
    conceptSummaryMd:
      'Combina objetos usando spread (`{ ...defaults, ...input }`) para aplicar valores por defecto sin modificar el objeto recibido.',
    files: [
      {
        name: 'solution.mjs',
        language: 'javascript',
        content: `export function buildConfig(overrides = {}) {
  const defaults = {
    theme: 'dark',
    prefix: '!',
    timeoutMs: 5000,
  };
  return defaults;
}
`,
      },
    ],
    testsSummary: [
      { id: 'ob1', label: 'Mantiene defaults si no se pasan overrides' },
      { id: 'ob2', label: 'Sobrescribe solo las propiedades indicadas' },
      { id: 'ob3', label: 'Devuelve una instancia nueva (no muta overrides)' },
    ],
    hints: ['Retorna `{ ...defaults, ...overrides }`.'],
    flowNodes: [
      { id: 'n1', label: 'Input: overrides {}', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: '{ ...defaults, ...overrides }', kind: 'action', x: 30, y: 110 },
    ],
    testHarness: buildHarness(
      'solution.mjs',
      `
await check('ob1', 'Mantiene defaults si no se pasan overrides', (m, assert) => {
  assert.deepEqual(m.buildConfig(), { theme: 'dark', prefix: '!', timeoutMs: 5000 });
});
await check('ob2', 'Sobrescribe solo las propiedades indicadas', (m, assert) => {
  assert.deepEqual(m.buildConfig({ prefix: '/' }), { theme: 'dark', prefix: '/', timeoutMs: 5000 });
});
await check('ob3', 'Devuelve una instancia nueva (no muta overrides)', (m, assert) => {
  const input = { prefix: '?' };
  const out = m.buildConfig(input);
  assert.notEqual(out, input);
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'ob1', label: 'Mantiene defaults', ok: /defaults/.test(code) },
        { id: 'ob2', label: 'Sobrescribe con overrides', ok: /\.\.\.overrides/.test(code) },
        { id: 'ob3', label: 'Devuelve instancia nueva', ok: /\{\s*\.\.\.defaults/.test(code) },
      ]),
  },
  {
    id: 'js-05-async-bug',
    trackId: 'js-ts-moderno',
    order: 5,
    type: 'bug_hunt',
    title: 'Bug Hunt: Promesa Olvidada',
    estimatedMinutes: 14,
    solutionFilename: 'reward.mjs',
    conceptSummaryMd:
      'Llamar una función `async` sin `await` devuelve una `Promise` pendiente. Valida las entradas antes de iniciar trabajo asíncrono.',
    files: [
      {
        name: 'reward.mjs',
        language: 'javascript',
        content: `async function fetchDailyCoins(userId) {
  return { userId, coins: 100 };
}

export async function claimReward(userId) {
  // BUG 1: si userId está vacío debe lanzar Error('userId requerido')
  // BUG 2: falta await al obtener los datos
  const data = fetchDailyCoins(userId);
  return \`\${data.userId} recibió \${data.coins} monedas\`;
}

claimReward('jordi').then(console.log);
`,
      },
    ],
    testsSummary: [
      { id: 'a1', label: 'Resuelve el string con 100 monedas usando await' },
      { id: 'a2', label: "Lanza Error('userId requerido') si userId está vacío" },
    ],
    hints: [
      'Añade `if (!userId) throw new Error("userId requerido");` al comienzo.',
      'Coloca `await` delante de `fetchDailyCoins(userId)`.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Input: userId', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: '!userId -> throw Error', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: 'await fetchDailyCoins()', kind: 'action', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'reward.mjs',
      `
await check('a1', 'Resuelve el string con 100 monedas usando await', async (m, assert) => {
  assert.equal(await m.claimReward('jordi'), 'jordi recibió 100 monedas');
});
await check('a2', "Lanza Error('userId requerido') si userId está vacío", async (m, assert) => {
  await assert.rejects(() => m.claimReward(''), /userId requerido/);
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'a1', label: 'Usa await', ok: /\bawait\s+fetchDailyCoins/.test(code) },
        { id: 'a2', label: 'Valida userId vacío', ok: /userId requerido/.test(code) },
      ]),
  },
  {
    id: 'js-06-audit-ai',
    trackId: 'js-ts-moderno',
    order: 6,
    type: 'audit_ai',
    title: 'Audita a la IA: Mutación + Fuga de Datos',
    estimatedMinutes: 14,
    solutionFilename: 'audit.mjs',
    conceptSummaryMd:
      'La IA generó esta función que "funciona" a simple vista, pero **muta el array original** y **expone el campo `passwordHash`** al devolver usuarios públicos.',
    files: [
      {
        name: 'audit.mjs',
        language: 'javascript',
        content: `export function sanitizeAndSortUsers(users) {
  // FALLO 1: .sort() muta el array original; usa [...users].sort(...)
  // FALLO 2: devuelve el objeto entero incluyendo passwordHash
  return users.sort((a, b) => b.xp - a.xp);
}
`,
      },
    ],
    testsSummary: [
      { id: 'au1', label: 'Ordena por xp descendente sin mutar el array original' },
      { id: 'au2', label: 'Elimina passwordHash de los objetos devueltos' },
    ],
    hints: [
      'Clona antes de ordenar: `[...users].sort((a, b) => b.xp - a.xp)`.',
      'Usa `.map(({ passwordHash, ...safe }) => safe)` para quitar el campo sensible.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Input: users[] con secretos', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: 'Clonar + Sort descendente', kind: 'action', x: 30, y: 110 },
      { id: 'n3', label: 'Strip passwordHash', kind: 'branch', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'audit.mjs',
      `
await check('au1', 'Ordena por xp descendente sin mutar el array original', (m, assert) => {
  const input = [
    { id: 1, xp: 10, passwordHash: 'secret1' },
    { id: 2, xp: 50, passwordHash: 'secret2' },
  ];
  const out = m.sanitizeAndSortUsers(input);
  assert.equal(out[0].id, 2);
  assert.equal(input[0].id, 1, 'No debe mutar el array original');
});
await check('au2', 'Elimina passwordHash de los objetos devueltos', (m, assert) => {
  const out = m.sanitizeAndSortUsers([{ id: 1, xp: 10, passwordHash: 'secret1' }]);
  assert.equal('passwordHash' in out[0], false, 'passwordHash no debe exponerse');
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'au1', label: 'No muta el array original', ok: /\[\s*\.\.\.users\s*\]/.test(code) || /toSorted/.test(code) },
        { id: 'au2', label: 'Elimina passwordHash', ok: /passwordHash/.test(code) && /\.map/.test(code) },
      ]),
  },

  // ============== TRACK 2: WEB, APIS Y DATOS ==============
  {
    id: 'web-01-json-parser',
    trackId: 'web-apis-datos',
    order: 1,
    type: 'coding_challenge',
    title: 'Parser Resiliente de JSON',
    estimatedMinutes: 10,
    solutionFilename: 'parser.mjs',
    conceptSummaryMd:
      'Nunca asumas que un `JSON.parse()` externo es válido. Captura errores con `try/catch` y devuelve un fallback controlado.',
    files: [
      {
        name: 'parser.mjs',
        language: 'javascript',
        content: `export function safeJsonParse(raw, fallback = null) {
  // Parsea raw con JSON.parse y devuelve fallback si falla
  return fallback;
}
`,
      },
    ],
    testsSummary: [
      { id: 'w1', label: 'Parsea JSON válido correctamente' },
      { id: 'w2', label: 'Devuelve fallback ante JSON corrupto sin lanzar excepción' },
    ],
    hints: ['Envuelve `return JSON.parse(raw);` dentro de `try { ... } catch { return fallback; }`.'],
    flowNodes: [
      { id: 'n1', label: 'Input: raw string', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: 'try JSON.parse(raw)', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: 'catch -> return fallback', kind: 'action', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'parser.mjs',
      `
await check('w1', 'Parsea JSON válido correctamente', (m, assert) => {
  assert.deepEqual(m.safeJsonParse('{"ok":true}'), { ok: true });
});
await check('w2', 'Devuelve fallback ante JSON corrupto sin lanzar excepción', (m, assert) => {
  assert.deepEqual(m.safeJsonParse('{roto', { empty: true }), { empty: true });
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'w1', label: 'Parsea JSON válido', ok: /JSON\.parse/.test(code) },
        { id: 'w2', label: 'Usa try/catch con fallback', ok: /try/.test(code) && /catch/.test(code) },
      ]),
  },
  {
    id: 'web-02-http-router',
    trackId: 'web-apis-datos',
    order: 2,
    type: 'coding_challenge',
    title: 'Mini Router HTTP REST',
    estimatedMinutes: 12,
    solutionFilename: 'router.mjs',
    conceptSummaryMd:
      'Un servidor web mapea `(method, path)` a códigos de estado HTTP (`200`, `201`, `404`).',
    files: [
      {
        name: 'router.mjs',
        language: 'javascript',
        content: `export function handleRequest(method, path) {
  // GET /api/health -> { status: 200, body: { ok: true } }
  // POST /api/items -> { status: 201, body: { created: true } }
  // Resto -> { status: 404, body: { error: 'Not Found' } }
  return { status: 404, body: { error: 'Not Found' } };
}
`,
      },
    ],
    testsSummary: [
      { id: 'hr1', label: 'GET /api/health devuelve 200' },
      { id: 'hr2', label: 'POST /api/items devuelve 201' },
      { id: 'hr3', label: 'Ruta inexistente devuelve 404' },
    ],
    hints: ['Comprueba `method === "GET" && path === "/api/health"` y `method === "POST" && path === "/api/items"`.'],
    flowNodes: [
      { id: 'n1', label: 'Input: method, path', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: 'Match ruta + método', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: 'Return { status, body }', kind: 'action', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'router.mjs',
      `
await check('hr1', 'GET /api/health devuelve 200', (m, assert) => {
  assert.deepEqual(m.handleRequest('GET', '/api/health'), { status: 200, body: { ok: true } });
});
await check('hr2', 'POST /api/items devuelve 201', (m, assert) => {
  assert.deepEqual(m.handleRequest('POST', '/api/items'), { status: 201, body: { created: true } });
});
await check('hr3', 'Ruta inexistente devuelve 404', (m, assert) => {
  assert.equal(m.handleRequest('GET', '/nope').status, 404);
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'hr1', label: 'GET /api/health -> 200', ok: /\/api\/health/.test(code) && /200/.test(code) },
        { id: 'hr2', label: 'POST /api/items -> 201', ok: /\/api\/items/.test(code) && /201/.test(code) },
        { id: 'hr3', label: 'Resto -> 404', ok: /404/.test(code) },
      ]),
  },
  {
    id: 'web-03-fetch-retry',
    trackId: 'web-apis-datos',
    order: 3,
    type: 'bug_hunt',
    title: 'Bug Hunt: Reintentos de API',
    estimatedMinutes: 15,
    solutionFilename: 'retry.mjs',
    conceptSummaryMd:
      'Al reintentar una petición de red que falla, debes capturar el error dentro del bucle y solo lanzar la excepción si se agotan todos los intentos.',
    files: [
      {
        name: 'retry.mjs',
        language: 'javascript',
        content: `export async function withRetry(fn, maxAttempts = 3) {
  // BUG: si fn() falla en el primer intento, sale sin reintentar
  return await fn();
}
`,
      },
    ],
    testsSummary: [
      { id: 'rt1', label: 'Reintenta y devuelve resultado si triunfa al 2º intento' },
      { id: 'rt2', label: 'Lanza error si falla todos los intentos' },
    ],
    hints: [
      'Usa un bucle `for (let attempt = 1; attempt <= maxAttempts; attempt++)` con `try/catch`.',
      'Si `attempt === maxAttempts`, vuelve a lanzar `err`.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Loop: 1..maxAttempts', kind: 'branch', x: 30, y: 20 },
      { id: 'n2', label: 'try await fn()', kind: 'action', x: 30, y: 110 },
      { id: 'n3', label: 'Si agota intentos -> throw', kind: 'action', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'retry.mjs',
      `
await check('rt1', 'Reintenta y devuelve resultado si triunfa al 2º intento', async (m, assert) => {
  let calls = 0;
  const out = await m.withRetry(async () => {
    calls++;
    if (calls < 2) throw new Error('fallo temporal');
    return 'ok';
  }, 3);
  assert.equal(out, 'ok');
  assert.equal(calls, 2);
});
await check('rt2', 'Lanza error si falla todos los intentos', async (m, assert) => {
  await assert.rejects(
    () => m.withRetry(async () => { throw new Error('caído'); }, 2),
    /caído/
  );
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'rt1', label: 'Bucle con try/catch', ok: /for\s*\(/.test(code) && /try/.test(code) },
        { id: 'rt2', label: 'Relanza error al agotar', ok: /throw/.test(code) },
      ]),
  },

  // ============== TRACK 3: BOTS Y AUTOMATIZACION ==============
  {
    id: 'bot-01-router',
    trackId: 'bots-automatizacion',
    order: 1,
    type: 'coding_challenge',
    title: 'Router de Comandos de Bot',
    estimatedMinutes: 15,
    solutionFilename: 'router.mjs',
    conceptSummaryMd:
      'Antes de conectar un bot a Discord, su lógica central debe ser pura y testeable: parsear prefijo, extraer comando/argumentos y despachar handlers.',
    files: [
      {
        name: 'router.mjs',
        language: 'javascript',
        content: `export function handleBotMessage(content, prefix = '!') {
  if (!content.startsWith(prefix)) return null;

  const [cmd, ...args] = content.slice(prefix.length).trim().split(/\\s+/);
  if (cmd === 'ping') return 'Pong!';
  if (cmd === 'say') return args.join(' ') || 'Uso: !say <mensaje>';

  return \`Comando desconocido: \${cmd}\`;
}

console.log(handleBotMessage('!ping'));
`,
      },
    ],
    testsSummary: [
      { id: 'b1', label: 'Ignora mensajes sin el prefijo devolviendo null' },
      { id: 'b2', label: "Responde 'Pong!' con '!ping'" },
      { id: 'b3', label: "Repite argumentos con '!say hola mundo'" },
    ],
    hints: [
      'Asegúrate de devolver `null` si `!content.startsWith(prefix)`.',
      'Usa `args.join(" ")` para reconstruir la frase después del comando.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Mensaje entrante', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: 'Empieza por prefix ?', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: 'Despachar ping / say', kind: 'action', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'router.mjs',
      `
await check('b1', 'Ignora mensajes sin el prefijo devolviendo null', (m, assert) => {
  assert.equal(m.handleBotMessage('hola'), null);
});
await check('b2', "Responde 'Pong!' con '!ping'", (m, assert) => {
  assert.equal(m.handleBotMessage('!ping'), 'Pong!');
});
await check('b3', "Repite argumentos con '!say hola mundo'", (m, assert) => {
  assert.equal(m.handleBotMessage('!say hola mundo'), 'hola mundo');
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'b1', label: 'Ignora sin prefijo', ok: /startsWith/.test(code) },
        { id: 'b2', label: "Responde 'Pong!'", ok: /Pong!/.test(code) },
        { id: 'b3', label: 'Repite argumentos', ok: /args\.join/.test(code) },
      ]),
  },
  {
    id: 'bot-02-cooldowns',
    trackId: 'bots-automatizacion',
    order: 2,
    type: 'coding_challenge',
    title: 'Sistema de Cooldowns con Map',
    estimatedMinutes: 14,
    solutionFilename: 'cooldowns.mjs',
    conceptSummaryMd:
      'Los bots profesionales protegen sus comandos de spam guardando `userId -> expiresAt` en un `Map`.',
    files: [
      {
        name: 'cooldowns.mjs',
        language: 'javascript',
        content: `export function createCooldownTracker(cooldownMs = 5000) {
  const store = new Map();

  return function canExecute(userId, now = Date.now()) {
    // Si userId tiene un timestamp futuro (> now), devuelve false
    // Si no, guarda now + cooldownMs y devuelve true
    return true;
  };
}
`,
      },
    ],
    testsSummary: [
      { id: 'cd1', label: 'Permite la primera ejecución del usuario' },
      { id: 'cd2', label: 'Bloquea si vuelve a ejecutar antes de cooldownMs' },
      { id: 'cd3', label: 'Vuelve a permitir cuando expira el cooldown' },
    ],
    hints: [
      'Lee `const expiresAt = store.get(userId) ?? 0;`',
      'Si `now < expiresAt` retorna `false`; en caso contrario `store.set(userId, now + cooldownMs)` y retorna `true`.',
    ],
    flowNodes: [
      { id: 'n1', label: 'Input: userId, now', kind: 'input', x: 30, y: 20 },
      { id: 'n2', label: 'now < store.get(userId) ?', kind: 'branch', x: 30, y: 110 },
      { id: 'n3', label: 'Actualizar Map / Return bool', kind: 'action', x: 30, y: 200 },
    ],
    testHarness: buildHarness(
      'cooldowns.mjs',
      `
await check('cd1', 'Permite la primera ejecución del usuario', (m, assert) => {
  const can = m.createCooldownTracker(5000);
  assert.equal(can('u1', 1000), true);
});
await check('cd2', 'Bloquea si vuelve a ejecutar antes de cooldownMs', (m, assert) => {
  const can = m.createCooldownTracker(5000);
  can('u1', 1000);
  assert.equal(can('u1', 3000), false);
});
await check('cd3', 'Vuelve a permitir cuando expira el cooldown', (m, assert) => {
  const can = m.createCooldownTracker(5000);
  can('u1', 1000);
  assert.equal(can('u1', 6000), true);
});`
    ),
    evaluateFallback: (code) =>
      checkList([
        { id: 'cd1', label: 'Usa Map', ok: /store\.get/.test(code) && /store\.set/.test(code) },
        { id: 'cd2', label: 'Bloquea antes de expirar', ok: /false/.test(code) },
        { id: 'cd3', label: 'Permite tras expirar', ok: /cooldownMs/.test(code) },
      ]),
  },
];

export const INITIAL_MISSIONS: ExtendedMission[] = rawMissions.map((m) => ({
  ...m,
  flowEdges: linearEdges(m.flowNodes),
}));
