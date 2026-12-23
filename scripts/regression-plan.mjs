/**
 * Plano do portão de não-regressão — lógica pura (sem IO), testada por
 * `scripts/test-regression-plan.mjs`.
 *
 * Orientado à lógica de negócio do app:
 *   - Passos descobertos sozinhos dos scripts `test:*` do package.json (um
 *     teste novo entra no portão só por ter o seu script `test:…`).
 *   - Cada ficheiro pertence a uma ÁREA DE NEGÓCIO (IA, sync, auth, leitor,
 *     planos, cartões…) com a criticidade da skill `regression-test` §3.1.
 *   - Escalada pelo dado, não só pelo caminho: um módulo cujo formato é
 *     sincronizado (importado por `syncedStores.ts`) é dado do utilizador →
 *     Crítica, esteja onde estiver.
 *   - O relatório diz que regras validadas (`validated.md`) estão em jogo e que
 *     código mudado fica sem teste, por área.
 */

/** Ordem de criticidade (índice maior = mais crítico). */
export const LEVELS = ["Baixa", "Média", "Alta", "Crítica"];

/** Sinais obrigatórios por nível (skill regression-test §3.1). */
export const SIGNALS = {
  Crítica:
    "portão completo · teste novo do caso (incl. falha: rede, quota, dados antigos) · diff linha a linha · migração provada · plano de reverter",
  Alta: "portão completo · headless do fluxo sem pageerror/consola · consumidores do partilhado revistos (grep)",
  Média: "tsc + teste da área · headless a 360px sem overflow · claro e escuro se mexer em cores",
  Baixa: "tsc · chaves novas em fr e ht · sem chaves órfãs",
};

/**
 * Áreas de negócio (a primeira que corresponder ganha).
 * `tags`: etiquetas usadas em validated.md (`data · etiqueta · …`).
 */
export const AREAS = [
  { id: "servidor", label: "Servidor / API (IA, áudio)", level: "Crítica", tags: ["IA"], match: [/^api\//, /^vercel\.json$/] },
  { id: "sync", label: "Sync / Firestore", level: "Crítica", tags: [], match: [/^src\/features\/user-sync\//, /^firestore\.rules$/] },
  { id: "auth", label: "Autenticação", level: "Crítica", tags: ["auth"], match: [/^src\/features\/(consumer|editorial)-auth\//, /^src\/lib\/firebase/] },
  {
    id: "armazenamento",
    label: "Armazenamento local",
    level: "Crítica",
    tags: [],
    match: [/^src\/services\/storage\//, /^src\/storage\//, /^src\/(offlineStorageGuard|cleanSlate)\.ts$/],
  },
  {
    id: "build",
    label: "Build / nativo / dependências",
    level: "Crítica",
    tags: ["nativo"],
    match: [
      /^package(-lock)?\.json$/,
      /^(vite|vitest)\.config\./,
      /^tsconfig/,
      /^capacitor\.config\./,
      /^android\//,
      /^src\/native\//,
      /^src\/nativeChrome\.ts$/,
      /^scripts\/(test-regression|regression-plan)\.mjs$/,
    ],
  },
  { id: "ia", label: "IA (estudo, conversas, memória)", level: "Alta", tags: ["IA"], match: [/^src\/features\/ai-study\//, /^src\/components\/VerseStudyDrawer/] },
  { id: "cartoes", label: "Cartões de memorização", level: "Alta", tags: ["cartões"], match: [/^src\/features\/flashcards\//] },
  { id: "planos", label: "Planos de leitura", level: "Alta", tags: ["planos"], match: [/^src\/features\/reading-plans\//] },
  {
    id: "audio",
    label: "Áudio",
    level: "Alta",
    tags: ["áudio"],
    match: [/^src\/bible(Audio|NativeAudio)/, /^src\/youversion\/audio/, /^src\/store\/useAudioTimeStore/, /^src\/components\/BibleAudio/],
  },
  {
    id: "marcas",
    label: "Marcas, notas e surlignages",
    level: "Alta",
    tags: ["marcas", "surlignages"],
    match: [/^src\/verse(Marks|Colors)\.ts$/, /^src\/bible\/(verseNotes|markVersion)\.ts$/, /^src\/store\/useVerseMarksStore/, /^src\/components\/BibleMarksSheet/],
  },
  {
    id: "pesquisa",
    label: "Pesquisa na Bíblia",
    level: "Alta",
    tags: [],
    match: [/^src\/bible\/(verseSearch|localVerseSearch|searchTestament|wordSearch|verseIndexCache)/, /^src\/components\/(SearchBooks|BiblePassageWordSearch)/],
  },
  { id: "partilha", label: "Partilha de versículos", level: "Média", tags: ["partilha"], match: [/^src\/share(Verse|Status)/, /^src\/components\/(BibleShareSheet|ShareStatusEditor)/] },
  { id: "arranque", label: "Arranque", level: "Alta", tags: ["boot"], match: [/^src\/boot\//, /^src\/main\.tsx$/, /^src\/swUpdateManager\.ts$/, /^index\.html$/] },
  {
    id: "leitor",
    label: "Leitor da Bíblia",
    level: "Alta",
    tags: ["leitor", "scroll", "carregamento", "renders", "versões", "controlos", "tela cheia", "rodapé"],
    match: [/^src\/bible/, /^src\/hooks\//, /^src\/components\/(Bible|Chapter|VerseTabs)/, /^src\/store\//, /^src\/(readingHabits|activityLog)\.ts$/],
  },
  {
    id: "dados-biblicos",
    label: "Textos bíblicos e dados",
    level: "Alta",
    tags: ["versões"],
    match: [/^public\/bibles?\//, /^data\//, /^scripts\/fixtures\//],
  },
  { id: "textos", label: "Textos da interface (i18n)", level: "Baixa", tags: [], match: [/^src\/i18n\//] },
  { id: "docs", label: "Docs, skills e testes", level: "Baixa", tags: ["skills"], match: [/\.md$/, /^\.cursor\//, /^scripts\/test-/] },
  {
    id: "ui",
    label: "Interface / tema / tipografia",
    level: "Média",
    tags: ["tema", "tipografia", "UI"],
    match: [/^src\//, /^public\//],
  },
];

const FALLBACK = { id: "outro", label: "Outros", level: "Média", tags: [], match: [] };

export const areaOf = (file) => AREAS.find((a) => a.match.some((re) => re.test(file))) ?? FALLBACK;

export const maxLevel = (levels) =>
  levels.reduce((top, l) => (LEVELS.indexOf(l) > LEVELS.indexOf(top) ? l : top), "Baixa");

/** Criticidade de UM ficheiro: a da área, ou Crítica se o seu formato é sincronizado. */
export function fileLevel(file, syncedModules = new Set()) {
  if (syncedModules.has(file)) return { level: "Crítica", reason: "formato sincronizado (syncedStores)" };
  const area = areaOf(file);
  return { level: area.level, reason: area.label };
}

/* ----------------------------------------------------- passos descobertos */

/** Não são testes de comportamento (são o próprio portão). */
const NOT_STEPS = new Set(["test:regression", "test:changed", "test:coverage"]);

/**
 * Exceções onde o comando não diz tudo: entrada real do grafo e dados lidos
 * em runtime (mudados → o teste corre).
 */
export const STEP_OVERRIDES = {
  /* Smoke test do arranque no browser: qualquer mudança no app ou no build. */
  boot: { also: [/^src\//, /^index\.html$/, /^public\//, /^vite\.config\./, /^vite\.devApi\.ts$/] },
  "user-sync": { entry: "scripts/test-user-sync/test.ts", also: [/^scripts\/test-user-sync\//] },
  "version-switch": { data: [/^public\/bibles\//] },
  "dict-rebuild": { data: [/^public\/bibles\//, /^scripts\/fixtures\/dict-ocr\//] },
  "henoch-import": { data: [/^data\/bible\/apocrypha\//] },
  "henoch-integrity": { data: [/^data\/bible\/apocrypha\//, /^public\/bible\/apocrypha\//] },
};

const ENTRY_RE = /^(?:tsx|node)\s+(scripts\/\S+\.(?:ts|mts|mjs|js))(?:\s|$)/;

/**
 * Passos a partir de `package.json#scripts`. Scripts que correm o mesmo
 * ficheiro contam uma vez (o primeiro nome); os repetidos vão em `duplicates`.
 */
export function discoverSteps(scripts) {
  const steps = [];
  const duplicates = [];
  const unparsed = [];
  const byEntry = new Map();
  for (const [script, command] of Object.entries(scripts ?? {})) {
    if (!script.startsWith("test:") || NOT_STEPS.has(script)) continue;
    const name = script.slice("test:".length);
    const override = STEP_OVERRIDES[name] ?? {};
    const entry = override.entry ?? String(command).match(ENTRY_RE)?.[1];
    if (!entry) {
      unparsed.push(script);
      continue;
    }
    if (byEntry.has(entry)) {
      duplicates.push({ script, same: `test:${byEntry.get(entry)}` });
      continue;
    }
    byEntry.set(entry, name);
    steps.push({ name, run: script, entry, data: override.data, also: override.also });
  }
  return { steps, duplicates, unparsed };
}

/** Ficheiros de teste sem script `test:*` (nunca correriam no portão). */
export function orphanTests(testFiles, steps) {
  const entries = new Set(steps.map((s) => s.entry));
  const dirs = steps.flatMap((s) => s.also ?? []);
  return testFiles.filter(
    (f) => /^scripts\/test-[^/]+\.(ts|mjs)$/.test(f) && !entries.has(f) && !dirs.some((re) => re.test(f)) && !/^scripts\/test-regression\.mjs$/.test(f),
  );
}

/* --------------------------------------------------- regras validadas */

/** Linhas de validated.md: `- data · etiqueta · comportamento · commit`. */
export function parseValidated(text) {
  const rules = [];
  /* CRLF (checkout no Windows com autocrlf): o « $ » não passa o \r. */
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^- (.+?) · (.+?) · (.+)$/);
    if (m) rules.push({ date: m[1], tag: m[2].trim(), text: m[3] });
  }
  return rules;
}

export function rulesFor(area, rules) {
  return rules.filter((r) => area.tags.includes(r.tag));
}

/* ---------------------------------------------------------------- plano */

const CODE = /\.(ts|tsx|mjs|js|cjs)$/;

/**
 * @param files      ficheiros mudados (relativos à raiz)
 * @param steps      passos descobertos
 * @param reachOf    (entry) => Set de ficheiros alcançados pelo teste
 * @param synced     Set dos módulos cujo formato é sincronizado
 */
export function planChange({ files, steps, reachOf, synced = new Set() }) {
  if (!files.length) return { level: "nada mudou", full: false, tsc: false, steps: [], files, areas: [], uncovered: [] };

  const perFile = files.map((f) => ({ file: f, area: areaOf(f), ...fileLevel(f, synced) }));
  const areas = [];
  for (const p of perFile) {
    let entry = areas.find((a) => a.area.id === p.area.id);
    if (!entry) areas.push((entry = { area: p.area, level: p.level, files: [], reasons: new Set() }));
    entry.files.push(p.file);
    entry.level = maxLevel([entry.level, p.level]);
    if (p.level === "Crítica" && p.reason !== p.area.label) entry.reasons.add(p.reason);
  }
  areas.sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level));
  const level = maxLevel(perFile.map((p) => p.level));

  const code = files.filter((f) => CODE.test(f) && !f.startsWith("scripts/test-"));
  const covered = new Set();
  const reached = steps.filter((step) => {
    const linked = files.some(
      (f) => f === step.entry || step.data?.some((re) => re.test(f)) || step.also?.some((re) => re.test(f)),
    );
    const reach = code.length ? reachOf(step.entry) : new Set();
    const hits = code.filter((f) => reach.has(f));
    hits.forEach((f) => covered.add(f));
    return linked || hits.length > 0;
  });
  const uncovered = code.filter((f) => !covered.has(f));
  const anyCode = code.length > 0 || files.some((f) => f.startsWith("scripts/test-"));

  /* Crítica e Alta → portão completo (§3.1); Média/Baixa → só o alcançado. */
  const full = level === "Crítica" || level === "Alta";
  return {
    level,
    full,
    tsc: full || anyCode,
    steps: full ? steps : reached,
    reached,
    files,
    areas,
    uncovered,
  };
}

/* ------------------------------------------------------- mapa de cobertura */

/** Por área: ficheiros de código, quantos algum teste alcança e os que não. */
export function coverageByArea(codeFiles, reachedByTests) {
  const out = new Map();
  for (const f of codeFiles) {
    const area = areaOf(f);
    const row = out.get(area.id) ?? { area, total: 0, covered: 0, logic: [], ui: [] };
    row.total++;
    if (reachedByTests.has(f)) row.covered++;
    else (f.endsWith(".tsx") ? row.ui : row.logic).push(f);
    out.set(area.id, row);
  }
  return [...out.values()].sort((a, b) => b.logic.length - a.logic.length);
}
