/**
 * Livre d'Hénoch (trad. F. Martin et al., Letouzey et Ané, 1906) → JSON de
 * leitura no formato dos livros do Biblos.
 *
 * Fonte: Wikisource (fr) — as páginas separam a tradução do aparato crítico.
 * Instantâneo fixo (revisão de cada página) em data/bible/apocrypha/sources/;
 * a segunda leitura independente (OCR do archive.org) repõe fronteiras de
 * versículo perdidas e lista as divergências para revisão. Nada é reescrito
 * além das correções registadas no relatório.
 *
 * Usage:
 *   npm run henoch:import                 # valida + relatório (docs/review/henoch-import-report.md)
 *   npm run henoch:import -- --write      # grava eno-martin1906.json + manifesto
 *   npm run henoch:import -- --fetch      # actualiza o instantâneo do Wikisource
 *   npm run henoch:import -- --src <lelivredhnoch00mart.txt> --write   # regenera a referência OCR
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  fetchSnapshot,
  readSnapshot,
  wikisourceScanPages,
  writeSnapshot,
  type WikisourceSnapshot,
} from "./henoch/wikisource.ts";
import { compareBooks, repairMissingVerses } from "./henoch/crosscheck.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data/bible/apocrypha/eno-martin1906.json");
export const MANIFEST = join(ROOT, "data/bible/apocrypha/eno-martin1906.manifest.json");
const SNAPSHOT = join(ROOT, "data/bible/apocrypha/sources/henoch-wikisource.json");
const OCR_REFERENCE = join(ROOT, "data/bible/apocrypha/sources/henoch-ocr-archive.json");
const REPORT = join(ROOT, "docs/review/henoch-import-report.md");

/** Páginas do scan com a tradução (p. 1–287 do livro). */
export const FIRST_PAGE = 159;
export const LAST_PAGE = 445;

export type HenochVerse = { number: number; text: string };
export type HenochChapter = { chapter: number; heading: string; verses: HenochVerse[] };
export type HenochSection = { title: string; startChapter: number };
export type HenochBook = {
  version: string;
  book: string;
  usfm: string;
  title: string;
  language: string;
  source: string;
  sections: HenochSection[];
  chapters: HenochChapter[];
};

/**
 * Página do scan. Com `notes` (fonte que já separa a tradução do aparato, ex.
 * Wikisource), `lines` é só o texto: não se procura onde começam as notas nem
 * se filtra o latim — as notas servem só para tirar as chamadas do texto.
 */
export type ScanPage = { page: number; lines: string[]; notes?: string[] };

/** Divide o ficheiro em páginas do scan. */
export function readScanPages(text: string): ScanPage[] {
  const pages: ScanPage[] = [];
  let cur: ScanPage | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^----- P[aá]gina (\d+) \/ \d+ \[\w+\] -----$/);
    if (m) {
      cur = { page: Number(m[1]), lines: [] };
      pages.push(cur);
      continue;
    }
    const line = raw.trim();
    if (cur && line) cur.lines.push(line);
  }
  return pages;
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
export function romanToInt(s: string): number {
  const r = s.toUpperCase().replace(/ER$/, "");
  let n = 0;
  for (let i = 0; i < r.length; i++) {
    const v = ROMAN[r[i]!] ?? 0;
    const next = ROMAN[r[i + 1]!] ?? 0;
    n += v < next ? -v : v;
  }
  return n;
}

/** Cabeçalho corrido: nº de página (com lixo de OCR), "LIVRE D'HÉNOCH", "VI, 3-6.". */
function isRunningHeader(line: string): boolean {
  if (line.length > 48) return false;
  return (
    /^\d{1,3}\S{0,2}$/.test(line) ||
    /LIVRE D.{1,5}N[O0]C/i.test(line) ||
    /^-?[IVXLC]+[,.]\s*\d{1,3}(\s*-\s*([IVXLC]+[,.]?\s*)?(\d{1,3})?)?[.,]?$/i.test(line)
  );
}

const CHAPTER_LINE = /^CHAPITRE\s+([IVXLC]+|Ier)$/;
/** Títulos de parte: "IRE PARTIE", "LIVRE DES PARABOLES", "(CHAP. VI-XXXVI)", "APPENDICE"… */
const PART_LINE = /^(I{1,3}|IV|V)(RE|E|ME)\s+PARTIE$/i;
const PART_RANGE = /^\(\s*CHAP[.,]/i;

/**
 * Cabeçalho "VI, 3-6." ou "VII, 4 - VIII, 1." → maior versículo visto por
 * capítulo (controlo: nenhum versículo perdido no fim do capítulo).
 */
function noteHeaderRange(line: string, max: Map<number, number>, near: number): void {
  const re = /([IVXLC]+)[,.]\s*(\d{1,3})(?:\s*-\s*(?:([IVXLC]+)[,.]?\s*)?(\d{1,3}))?/g;
  for (const m of line.matchAll(re)) {
    const ch1 = romanToInt(m[1]!);
    const put = (ch: number, v: number) => {
      // Só capítulos vizinhos do atual: "XI, 6-8." pode ser OCR de "LXI, 6-8.".
      if (Math.abs(ch - near) <= 1 && v > (max.get(ch) ?? 0)) max.set(ch, v);
    };
    put(ch1, Number(m[2]));
    if (m[4]) put(m[3] ? romanToInt(m[3]) : ch1, Number(m[4]));
  }
}

/** Expressões que só aparecem no aparato crítico / comentário. */
const NOTE_SIGNATURE =
  /\bmss\.|manque dans (?:le|les|[A-Z])|\s-\s[A-Z][a-z]?\d?(?:,\s*[A-Z][a-z]?\d?)*\s*:\s*«|^-\s*«|this MS|\b(?:nominatif|accusatif|génitif)\b|\bCharles\b|Dillmann|Flemming|Radermacher|d'après le grec \S*[α-ω]/u;

/** Linha que abre a zona de notas no pé da página. */
function isNoteStart(line: string, expectedVerse: number): boolean {
  // Variante etíope: "1 M : …", "2 « Du Saint. »", "1 Tous les mss…"
  if (/^\d{1,2}\s+[«"A-ZÀ-ÝŒ(<]/u.test(line)) return true;
  // Nota com espaço antes do ponto: "1 . Nard pur. - litt. …"
  if (/^\d{1,2}\s\.\s/.test(line)) return true;
  // Sigla de manuscrito lida como algarismo: "1 4 : « Je vis… »"
  if (/^\d{1,2}\s+\d\s*:/.test(line)) return true;
  // "1" lido como "I"/"l" pelo OCR: "I G : « … »", "I « Soudain » manque…"
  if (/^[Il]\s+(«|[A-Z][a-z]?\d?\s*[,:])/.test(line)) return true;
  // Continuação de nota da página anterior (sem número): assinaturas do aparato.
  if (NOTE_SIGNATURE.test(line)) return true;
  // Variante grega: "a « Pour repousser… »", "b D'après le grec…"
  if (/^[a-k]\s+[«"A-ZÀ-ÝŒ(<]/u.test(line)) return true;
  // Comentário por versículo: "6. Telle est…", "3-4. Cf…" — refere versículos
  // já impressos; um número ≥ ao esperado é texto (versículo seguinte).
  const c = line.match(/^(\d{1,3})(?:\s*-\s*\d{1,3})?\.\s/);
  if (c && (Number(c[1]) < expectedVerse || /^\d{1,3}\s*-/.test(line))) return true;
  return false;
}

/** Ids das notas desta página (para tirar as chamadas do texto). */
function noteIds(notes: string[]): { digits: Set<string>; letters: Set<string> } {
  const digits = new Set<string>();
  const letters = new Set<string>();
  for (const l of notes) {
    const d = l.match(/^(\d{1,2})\s+[«"A-ZÀ-ÝŒ(<]/u);
    if (d) digits.add(d[1]!);
    const a = l.match(/^([a-k])\s+[«"A-ZÀ-ÝŒ(]/u);
    if (a) letters.add(a[1]!);
  }
  return { digits, letters };
}

/** Pronomes/sujeitos antes do verbo « a » (não é chamada de nota). */
const VERB_A_SUBJECT = /(?:^|\s)(?:il|elle|on|qui|y|ce|cela|ceci|Il|Elle|On|Qui|Ce|Cela|n'y|l'|qu'il|qu'elle|il n'y)\s*$/;

/**
 * Tira as chamadas de nota do texto principal: algarismos e letras que têm
 * nota na mesma página. Números de versículo (seguidos de ". Maiúscula") ficam.
 */
export function stripNoteCalls(line: string, ids: { digits: Set<string>; letters: Set<string> }): string {
  // "|" = traço de coluna lido pelo OCR.
  let s = line.replace(/\s*\|\s*/g, " ").trim().replace(/(\d)\.([a-k])\s/g, "$1. ");
  // Colados à palavra: "Il2 sortira", "moi1 et", "brebis7," — em francês um
  // algarismo nunca se cola ao fim de uma palavra (os ordinais são "2e", "1er").
  s = s.replace(/(\p{L})(\d{1,2})(?=[\s,;.:!?»)\]>]|$)/gu, "$1");
  // Soltos: "Hénoch 1, comment", "genres 1. chacun"
  s = s.replace(/(\S)\s(\d{1,2})(?=([\s,;:!?»)\]>]|\.(?!\s+[«"A-ZÀ-ÝŒ(\[<])|$))/gu, (m, prev: string, d: string) =>
    ids.digits.has(d) && !/[\d;:,.»)]/.test(prev) ? prev : m,
  );
  // Letras gregas: "méchants a et", "marchera h de", "élus e;". b–k nunca são
  // palavras francesas soltas → saem sempre; "a" (verbo avoir) só com nota na página.
  s = s.replace(/(\S)\s([a-k])(?=[\s,;.:!?»)\]>]|$)/gu, (m, prev: string, letter: string, offset: number) => {
    if (letter !== "a") return prev;
    if (!ids.letters.has("a") || VERB_A_SUBJECT.test(s.slice(0, offset + prev.length))) return m;
    return prev;
  });
  // Início de linha: "h la terre", "e alors"
  s = s.replace(/^([b-k])\s(?=\p{Ll})/u, "");
  // Restituições < >: fica o texto, saem os sinais (e a letra de nota que
  // venha colada ao fecho: "< prononçant sa parabole >a, il dit").
  s = s
    .replace(/>\s?[a-k](?=[\s,;.:!?»)\]]|$)/g, ">")
    .replace(/<\s*/g, "")
    .replace(/\s*>/g, "");
  return s.replace(/\s{2,}/g, " ").trim();
}

/** Junta linhas: hífen de fim de linha antes de minúscula = palavra partida. */
/** Segunda parte de compostos franceses que mantêm o hífen (« engendrons-nous », « peut-être »). */
const HYPHEN_TAIL = /^(?:nous|vous|moi|toi|lui|leur|leurs|les|la|le|y|en|il|elle|ils|elles|on|ci|là|même|mêmes|être|dessus|dessous|dedans|dehors|delà|haut|bas|t-il|t-elle|t-on|à-dire)\b/u;

/** Vocabulário do próprio livro: palavras inteiras (com e sem hífen). */
export type WordBook = Set<string>;
export function buildWordBook(lines: Iterable<string>): WordBook {
  const words: WordBook = new Set();
  for (const l of lines) for (const w of l.toLowerCase().match(/[\p{L}]+(?:-[\p{L}]+)*/gu) ?? []) words.add(w);
  return words;
}

/**
 * Junta linhas. Hífen de fim de linha antes de minúscula: palavra partida
 * (cola) ou composto (mantém) — decide o vocabulário do livro e os sufixos
 * pronominais.
 */
export function joinLines(a: string, b: string, words?: WordBook): string {
  if (!a) return b;
  const head = a.match(/([\p{L}]+)-$/u);
  if (head && /^\p{Ll}/u.test(b)) {
    const tail = (b.match(/^[\p{L}]+/u) ?? [""])[0];
    const glued = (head[1]! + tail).toLowerCase();
    const hyph = `${head[1]!}-${tail}`.toLowerCase();
    const keep = words ? !words.has(glued) && (words.has(hyph) || HYPHEN_TAIL.test(b)) : HYPHEN_TAIL.test(b);
    return keep ? a + b : a.slice(0, -1) + b;
  }
  // Composto com maiúscula ("Moriso-" + "Lewa"): mantém o hífen, sem espaço.
  if (head && /^\p{Lu}/u.test(b)) return a + b;
  return `${a} ${b}`;
}

/**
 * Coluna latina paralela do apêndice (CVI): as linhas vêm intercaladas com as
 * francesas, sem alternância regular. Classificação por pistas de cada língua.
 */
const LATIN_WORDS = new Set(
  "autem ejus eius nisi filius filii filio filium filiorum dominum quum cum ait illi suum suo suæ possum scire sunt sicut cui natus oculi oculis capilli enim vero eum eam quia tunc dixit ego nostrum nostris patrem venit vidit erat esset omnia omnem annorum annos factum ad nive nemo hominum potest surrexit inter manus timuit narravit eamus secula viventem nobis super diebus quod ab ex ei ut post deus mihi fili tres erunt nomina ipse vocabitur quies requiem presta ostendit quadraginta creaturam deleat mittet quingentos interpretatur nate venisti radi solis candidiores septies corpori intueri obstetricis eadem hora qua procidit utero matris oravit laudavit nontius dei ve nientem".split(" "),
);
const FRENCH_WORDS = new Set(
  "le la les des du de il elle ils son sa ses une un au aux était qui que avec dans sur lui mon ma mes vers alors père fils pas ne nous vous comme moi je à où été sont fut eut enfant terre ciel anges yeux maison et car mais tout toute se".split(" "),
);
export function looksLatin(line: string): boolean {
  const words = line.toLowerCase().match(/[\p{L}æœ]+/gu) ?? [];
  let latin = (line.match(/æ/g) ?? []).length * 2;
  let french = (line.match(/[éèêàùçâîôû']/g) ?? []).length;
  for (const w of words) {
    if (LATIN_WORDS.has(w)) latin += 1;
    else if (FRENCH_WORDS.has(w)) french += 1;
    else if (/(?:um|orum|ibus|avit|ivit|unt|atur|itur|tur)$/.test(w) && w.length > 3) latin += 1;
  }
  // Empate com pista latina = latim (linhas curtas como "Noe, qui interpretatur re-").
  return latin > 0 && latin >= french;
}

type Event =
  | { kind: "section"; title: string }
  | { kind: "chapter"; n: number }
  | { kind: "heading"; text: string }
  | { kind: "text"; text: string; page: number }
  /** Martin imprime XCI, 12-17 depois de XCIII: o bloco volta ao seu capítulo. */
  | { kind: "resume"; n: number };

export function parseHenoch(pages: readonly ScanPage[]): { book: HenochBook; issues: string[] } {
  const issues: string[] = [];
  const events: Event[] = [];
  let expectedVerse = 1;
  let inAppendix = false;
  /** Mesmo estado do apêndice, para o corte das notas (corre antes dos eventos). */
  let latinZone = false;
  let pendingPart: string[] = [];
  let awaitingHeading = false;
  /** Maior versículo por capítulo segundo os cabeçalhos de página do livro. */
  const headerMax = new Map<number, number>();
  let lastChapter = 0;

  for (const p of pages) {
    if (p.page < FIRST_PAGE || p.page > LAST_PAGE) continue;
    const lines = [...p.lines];
    // Cabeçalho corrido (até 3 linhas no topo).
    for (let i = 0; i < 4 && lines.length && isRunningHeader(lines[0]!); i++) {
      noteHeaderRange(lines.shift()!, headerMax, lastChapter);
    }
    // Zona principal até à 1.ª linha de nota (fonte separada: já é só texto).
    const separated = p.notes != null;
    let cut = lines.length;
    let inHeading = false;
    for (let i = 0; i < (separated ? 0 : lines.length); i++) {
      const l = lines[i]!;
      if (CHAPTER_LINE.test(l) || /^FRAGMENT NOACHIQUE/i.test(l)) {
        expectedVerse = 1;
        lastChapter = CHAPTER_LINE.test(l) ? romanToInt(l.match(CHAPTER_LINE)![1]!) : 106;
        inHeading = CHAPTER_LINE.test(l);
        latinZone = /^FRAGMENT NOACHIQUE/i.test(l);
        continue;
      }
      // Bloco deslocado ("XCI, 12-17 (voir …)"): a contagem recomeça no 12.
      const movedStart = l.match(/^[IVXLC]+,\s*(\d{1,3})\s*-\s*\d{1,3}\s*\(voir/);
      if (movedStart) {
        expectedVerse = Number(movedStart[1]);
        continue;
      }
      // Coluna latina do apêndice: os números dela não contam.
      if (latinZone && (l.includes("|") ? false : looksLatin(l))) continue;
      if (inHeading) {
        if (/^\[?1\.\s/.test(l)) inHeading = false;
        else {
          if (/\.$/.test(l)) inHeading = false;
          continue;
        }
      }
      if (isNoteStart(l.replace(/^C[VI]+\.\s+(?=\d+\.)/, ""), expectedVerse)) {
        cut = i;
        break;
      }
      // Seguir o nº de versículo esperado dentro da página (para a regra acima).
      for (const m of l.matchAll(/(?<=^|[\s\[])(\d{1,3})a?\.(?=\s+[«"A-ZÀ-ÝŒ(\[<])/gu)) {
        const n = Number(m[1]);
        if (n >= expectedVerse && n <= expectedVerse + 3) expectedVerse = n + 1;
      }
    }
    const main = lines.slice(0, cut);
    const ids = noteIds(separated ? p.notes! : lines.slice(cut));

    for (let i = 0; i < main.length; i++) {
      const l = main[i]!;
      const ch = l.match(CHAPTER_LINE);
      if (ch) {
        inAppendix = false;
        if (pendingPart.length) {
          events.push({ kind: "section", title: pendingPart.join(" — ") });
          pendingPart = [];
        }
        events.push({ kind: "chapter", n: romanToInt(ch[1]!) });
        awaitingHeading = true;
        continue;
      }
      if (PART_LINE.test(l)) {
        pendingPart = [l.replace(/^(I{1,3}|IV|V)(RE|E|ME)/i, (m) => m.toUpperCase())];
        continue;
      }
      if (/^(INTRODUCTION|LIVRE D.HÉNOCH)$/i.test(l) && !events.some((e) => e.kind === "chapter")) {
        if (/^INTRODUCTION$/i.test(l)) pendingPart = ["Introduction"];
        continue;
      }
      if (PART_RANGE.test(l)) continue;
      const moved = l.match(/^([IVXLC]+),\s*\d{1,3}\s*-\s*\d{1,3}\s*\(voir/);
      if (moved) {
        events.push({ kind: "resume", n: romanToInt(moved[1]!) });
        continue;
      }
      if (pendingPart.length && /^[A-ZÀ-ÝŒ'’ ,.-]{6,}$/.test(l)) {
        pendingPart.push(l);
        continue;
      }
      if (/^APPENDICE$/i.test(l)) {
        inAppendix = true;
        events.push({ kind: "section", title: "Appendice" });
        continue;
      }
      if (/^FRAGMENT NOACHIQUE/i.test(l)) {
        // O cap. CVI não tem "CHAPITRE CVI": abre aqui.
        events.push({ kind: "chapter", n: 106 }, { kind: "heading", text: "Fragment noachique." });
        continue;
      }
      if (awaitingHeading) {
        // "1. Il…" ou "[1. Et il me dit" (interpolação desde o v. 1) abre o texto.
        if (/^\[?1\.\s/.test(l)) {
          awaitingHeading = false;
        } else {
          // Título do capítulo (1–3 linhas, acaba em ".").
          events.push({ kind: "heading", text: l });
          if (/\.$/.test(l)) awaitingHeading = false;
          continue;
        }
      }
      // Apêndice CVI: coluna latina intercalada com a francesa.
      let src = l;
      if (inAppendix && !separated) {
        // "francês | latim" na mesma linha do OCR.
        if (src.includes("|")) src = src.split("|")[0]!.trim();
        if (!src || looksLatin(src)) continue;
      }
      const text = stripNoteCalls(src.replace(/^C[VI]+\.\s+(?=\d+\.)/, ""), ids);
      if (text) events.push({ kind: "text", text, page: p.page });
    }
  }

  // Vocabulário do livro (palavras inteiras dentro das linhas) para os hífenes.
  const wordBook = buildWordBook(events.flatMap((e) => (e.kind === "text" ? [e.text.replace(/\S+-$/u, "")] : [])));
  // Montagem: capítulos (com segmentos, para os blocos deslocados), títulos.
  const byChapter = new Map<number, { heading: string[]; segments: string[] }>();
  const sections: HenochSection[] = [];
  let curN: number | null = null;
  let pendingSection: string | null = null;
  for (const e of events) {
    if (e.kind === "section") pendingSection = e.title;
    else if (e.kind === "chapter") {
      curN = e.n;
      if (!byChapter.has(e.n)) byChapter.set(e.n, { heading: [], segments: [""] });
      else issues.push(`capítulo ${e.n}: aparece duas vezes`);
      if (pendingSection) {
        sections.push({ title: pendingSection, startChapter: e.n });
        pendingSection = null;
      }
    } else if (e.kind === "resume") {
      curN = e.n;
      byChapter.get(e.n)?.segments.push("");
    } else if (curN != null) {
      const c = byChapter.get(curN)!;
      if (e.kind === "heading") c.heading.push(e.text);
      else c.segments[c.segments.length - 1] = joinLines(c.segments.at(-1)!, e.text, wordBook);
    }
  }
  const chapters: HenochChapter[] = [...byChapter.entries()]
    .sort((x, y) => x[0] - y[0])
    .map(([n, c]) => {
      const verses = c.segments
        .filter((seg) => seg.trim())
        .flatMap((seg) => splitVerses(seg, n, issues))
        .sort((x, y) => x.number - y.number);
      verses.forEach((v, i) => {
        if (i > 0 && v.number !== verses[i - 1]!.number + 1) {
          issues.push(`${n}:${verses[i - 1]!.number + 1}${v.number - 1 > verses[i - 1]!.number + 1 ? `–${v.number - 1}` : ""}: versículo em falta (número não encontrado no texto)`);
        }
      });
      const heading = c.heading.join(" ").replace(/\s+/g, " ").trim();
      // Título repetido no início do v. 1 ("Les mauvaises actions… 1. Et maintenant"): sai.
      const first = verses[0];
      if (first && heading && first.text.startsWith(heading)) {
        first.text = first.text.slice(heading.length).replace(/^\s*1\.\s*/, "").trim();
        issues.push(`${n}:1: título do capítulo repetido no início do versículo — retirado`);
      }
      return { chapter: n, heading, verses };
    });

  // Controlos de estrutura.
  const nums = chapters.map((c) => c.chapter);
  for (let n = 1; n <= 108; n++) {
    const k = nums.filter((x) => x === n).length;
    if (k !== 1) issues.push(`capítulo ${n}: ${k === 0 ? "em falta" : `${k} vezes`}`);
  }
  for (const c of chapters) {
    if (!c.heading) issues.push(`capítulo ${c.chapter}: sem título`);
    const last = c.verses.at(-1)?.number ?? 0;
    const max = headerMax.get(c.chapter) ?? 0;
    if (max > last) issues.push(`capítulo ${c.chapter}: termina no versículo ${last}, mas o cabeçalho de página vai até ${max}`);
    for (const v of c.verses) {
      if (/(^|\s)\d{1,2}(\s|$)/.test(v.text)) issues.push(`${c.chapter}:${v.number}: algarismo solto (chamada de nota?) — « ${v.text.slice(0, 90)} »`);
      if (/\s[b-k](\s|[,;.:]|$)/.test(v.text)) issues.push(`${c.chapter}:${v.number}: letra solta (chamada de nota?) — « ${v.text.slice(0, 90)} »`);
    }
  }

  return {
    book: {
      version: "martin1906",
      book: "Eno",
      usfm: "ENO",
      title: "Hénoch",
      language: "fr",
      source:
        "Le Livre d'Hénoch, traduit sur le texte éthiopien par F. Martin, L. Delaporte, J. Françon, R. Legris, J. Pressoir (Paris, Letouzey et Ané, 1906). Texte numérique (OCR).",
      sections,
      chapters,
    },
    issues,
  };
}

/** Pares de algarismos que o OCR troca entre si (forma parecida). */
const OCR_DIGIT_PAIRS = new Set(["38", "83", "56", "65", "17", "71", "68", "86", "08", "80"]);

/** `a` e `b` só diferem num algarismo, e esse par é uma troca típica do OCR. */
export function ocrDigitSwap(a: string, b: string): boolean {
  if (a.length !== b.length || a === b) return false;
  let diffs = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (++diffs > 1 || !OCR_DIGIT_PAIRS.has(a[i]! + b[i]!)) return false;
  }
  return diffs === 1;
}

/**
 * Versículos: "N. " só abre versículo quando N é o seguinte da sequência e
 * vem antes de maiúscula (as chamadas de nota "1. chacun" ficam de fora).
 */
export function splitVerses(body: string, chapter: number, issues: string[]): HenochVerse[] {
  // Segmento começa no versículo indicado ("12. …"); sem número = versículo 1
  // (capítulos de um só versículo — III, IV, V… — não trazem "1.").
  // "[7. « Dans" → "7. [« Dans" (interpolação que começa no versículo);
  // "14a." = versículo 14 (o "14b." deslocado por Martin fica no texto).
  // "1 Or, lorsque…": número do v. 1 sem ponto (OCR) no início do capítulo.
  // A troca "[N. " → "N. [" vem antes, para "[1. Alors" também abrir o v. 1.
  const normalized = body.replace(/\[(\d{1,3})\.\s+/g, "$1. [");
  const lead =
    normalized.match(/^(\d{1,3})\.\s+/) ?? normalized.match(/^(1)\s+(?=[«"A-ZÀ-ÝŒ(\[])/u);
  const text = normalized
    .slice(lead ? lead[0].length : 0)
    .replace(/(\s)(\d{1,3})a\.(?=\s)/g, "$1$2.")
    // OCR: vírgula por ponto no número ("10, Et maintenant") depois de fim de frase.
    .replace(/([.!?»)\]]\s+)(\d{1,3}),(?=\s+[«"A-ZÀ-ÝŒ(])/gu, "$1$2.")
    // OCR: número colado às aspas ("3« Ce sont").
    .replace(/(^|\s)(\d{1,3})(?=«)/gu, "$1$2. ");
  const verses: HenochVerse[] = [];
  let number = lead ? Number(lead[1]) : 1;
  let expected = number + 1;
  let start = 0;
  // "N. Maiúscula" abre versículo; com minúscula só a partir de 10 (as chamadas
  // de nota da página são 1–9: "genres 1. chacun").
  // Lookahead nos espaços: "plaignait 1. 6. Alors" não pode consumir o espaço do "6.".
  const re = /(?<=^|\s)(\d{1,3})\.(?=\s+(\S))/gu;
  for (const m of text.matchAll(re)) {
    let n = Number(m[1]);
    const before = text.slice(Math.max(0, m.index! - 3), m.index!).trimEnd();
    const upper = /[«"A-ZÀ-ÝŒ(\[<]/u.test(m[2]!);
    // Dígito trocado pelo OCR (« 8. » por « 3. ») no início de um versículo:
    // fim de frase antes, maiúscula depois → é o versículo esperado.
    if (
      n !== expected &&
      upper &&
      /[.!?»)\]]$/.test(before) &&
      ocrDigitSwap(String(n), String(expected))
    ) {
      issues.push(`${chapter}:${expected}: número lido « ${n}. » corrigido para « ${expected}. » (dígito trocado pelo OCR)`);
      n = expected;
    }
    // Salto grande (bloco deslocado, ex. XCI 11 → 18) só no fim de frase e antes de maiúscula.
    const bigJump = n > expected + 2 && n <= expected + 9 && upper && /[.!?»)\]]$/.test(before);
    if (n < expected || (n > expected + 2 && !bigJump)) continue;
    // Minúscula a seguir: versículo só depois de pontuação ("multipliés ; 2. et").
    if (n < 10 && !upper && !/[;:,.»)\]—-]$/.test(before)) continue;
    verses.push({ number, text: text.slice(start, m.index).trim() });
    number = n;
    expected = n + 1;
    start = m.index! + m[0].length;
  }
  verses.push({ number, text: text.slice(start).trim() });
  for (const v of verses) {
    // Chamadas de nota cuja nota ficou na página seguinte: algarismo 1–9 solto
    // (o livro escreve os números por extenso).
    v.text = v.text.replace(/(\S)\s\d(?=[\s,;:!?»)\]]|$)/gu, "$1").replace(/\s{2,}/g, " ").trim();
    if (!v.text) issues.push(`${chapter}:${v.number}: versículo vazio`);
  }
  return verses;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Excepções revistas à mão (algarismos que as duas leituras mantêm). */
export const REVIEWED_EXCEPTIONS: Readonly<Record<string, string>> = {
  "74:15": "« 14b. » — versículo deslocado por Martin (marca do livro)",
  "84:2": "« ta puissance 2. » — chamada de nota nas duas leituras",
  "93:5": "« justice 10 » — chamada de nota nas duas leituras",
};

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * Texto de leitura a partir do Wikisource (instantâneo fixo), validado contra
 * o OCR do archive.org: o texto é o do Wikisource; o OCR só repõe fronteiras
 * de versículo perdidas e alimenta a lista de divergências para revisão.
 */
async function importFromWikisource() {
  let snapshot: WikisourceSnapshot;
  if (process.argv.includes("--fetch")) {
    snapshot = await fetchSnapshot();
    writeSnapshot(SNAPSHOT, snapshot);
  } else {
    snapshot = readSnapshot(SNAPSHOT);
  }
  const corrections: string[] = [];
  const { book, issues } = parseHenoch(wikisourceScanPages(snapshot, corrections));
  const reference = JSON.parse(readFileSync(OCR_REFERENCE, "utf8")) as HenochBook;
  repairMissingVerses(book, reference, issues);
  const agreement = compareBooks(book, reference);

  const revids = Object.values(snapshot.pages).map((p) => p.revid);
  const quality: Record<string, number> = {};
  for (const p of Object.values(snapshot.pages)) quality[p.quality] = (quality[p.quality] ?? 0) + 1;
  book.source =
    "Le Livre d'Hénoch, traduit sur le texte éthiopien par F. Martin, L. Delaporte, J. Françon, R. Legris, J. Pressoir (Paris, Letouzey et Ané, 1906). " +
    `Texte : Wikisource (fr), ${snapshot.index}, révisions fixées le ${snapshot.fetchedAt.slice(0, 10)} ; ` +
    "contrôlé contre l'OCR archive.org (lelivredhnoch00mart).";

  const verseCount = book.chapters.reduce((n, c) => n + c.verses.length, 0);
  const buckets = { exact: 0, high: 0, mid: 0, low: 0 };
  for (const a of agreement) {
    if (a.agreement === 1) buckets.exact++;
    else if (a.agreement >= 0.9) buckets.high++;
    else if (a.agreement >= 0.7) buckets.mid++;
    else buckets.low++;
  }

  // Relatório de revisão.
  const md: string[] = ["# Livre d'Hénoch — importação (Wikisource × OCR)", ""];
  md.push(
    `Capítulos: ${book.chapters.length} · versículos: ${verseCount} · ` +
      `páginas Wikisource: ${Object.keys(snapshot.pages).length} (nível de revisão: ${Object.entries(quality).map(([q, n]) => `${q}→${n}`).join(", ")}) · ` +
      `revisões ${Math.min(...revids)}–${Math.max(...revids)} (${snapshot.fetchedAt.slice(0, 10)})`,
    "",
  );
  md.push("Nível 1 = « non corrigé » (OCR do Wikisource), 3 = relido. O texto é o do Wikisource; o OCR do archive.org é a segunda leitura independente.", "");
  md.push("## Concordância por versículo (Wikisource × OCR)", "");
  md.push(`- iguais palavra a palavra: ${buckets.exact}`);
  md.push(`- ≥ 90 %: ${buckets.high}`);
  md.push(`- 70–90 %: ${buckets.mid}`);
  md.push(`- < 70 %: ${buckets.low} (quase sempre aparato crítico ou comentário no OCR antigo)`, "");
  md.push("## Correções automáticas", "");
  for (const c of corrections) md.push(`- ${c}`);
  for (const i of issues.filter((x) => /corrigido|separado|retirado/.test(x))) md.push(`- ${i}`);
  md.push("", "## Por rever contra o scan", "");
  for (const i of issues.filter((x) => !/corrigido|separado|retirado/.test(x))) md.push(`- [ ] ${i}`);
  md.push("", "### Versículos com leituras diferentes (< 90 %)", "");
  for (const a of agreement.filter((x) => x.agreement < 0.9)) {
    md.push(`- [ ] ${a.ref} (${Math.round(a.agreement * 100)} %): ${a.changes.slice(0, 10).join(" ; ")}`);
  }
  md.push("", "### Palavras lidas de forma diferente (≥ 90 %)", "");
  md.push("Formato: palavra do Wikisource ≠ palavra do OCR. « + » só no Wikisource, « - » só no OCR.", "");
  for (const a of agreement.filter((x) => x.agreement >= 0.9 && x.agreement < 1)) {
    md.push(`- ${a.ref}: ${a.changes.join(" ; ")}`);
  }
  md.push("", "## Excepções revistas", "");
  for (const [ref, why] of Object.entries(REVIEWED_EXCEPTIONS)) md.push(`- ${ref}: ${why}`);
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, md.join("\n") + "\n", "utf8");

  if (process.argv.includes("--write")) {
    const json = JSON.stringify(book, null, 1) + "\n";
    writeFileSync(OUT, json, "utf8");
    const manifest = {
      file: "eno-martin1906.json",
      sha256: sha256(json),
      chapters: book.chapters.length,
      verses: verseCount,
      versesPerChapter: Object.fromEntries(book.chapters.map((c) => [c.chapter, c.verses.length])),
      source: {
        wikisource: snapshot.index,
        snapshot: "sources/henoch-wikisource.json",
        fetchedAt: snapshot.fetchedAt,
        revisions: { min: Math.min(...revids), max: Math.max(...revids) },
        pageQuality: quality,
      },
      reference: "sources/henoch-ocr-archive.json",
      agreement: buckets,
      reviewedExceptions: REVIEWED_EXCEPTIONS,
    };
    writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + "\n", "utf8");
  }
  console.log(JSON.stringify({ chapters: book.chapters.length, verses: verseCount, agreement: buckets, issues: issues.length, written: process.argv.includes("--write") }));
}

/** Referência OCR (archive.org): só para regenerar `sources/henoch-ocr-archive.json`. */
function importOcrReference(src: string) {
  const { book, issues } = parseHenoch(readScanPages(readFileSync(src, "utf8")));
  if (process.argv.includes("--write")) {
    writeFileSync(OCR_REFERENCE, JSON.stringify(book, null, 1) + "\n", "utf8");
  }
  console.log(JSON.stringify({ reference: true, chapters: book.chapters.length, issues: issues.length, written: process.argv.includes("--write") }));
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const src = arg("src");
  if (src) importOcrReference(src);
  else await importFromWikisource();
}
