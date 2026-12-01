/**
 * Imagem de cabeçalho (hero) do leitor em tela cheia, por categoria canónica.
 * Um livro → uma categoria → uma ilustração (`public/hero/*.webp`). Igual em
 * todas as versões (S21, HT98): depende só do livro. Livros fora das 10
 * categorias (ex.: Hénoch, APOC) não têm hero.
 */

export type BookHeroCategoryId =
  | "creation"
  | "law"
  | "history"
  | "poetry"
  | "wisdom"
  | "prophets"
  | "jesus"
  | "church"
  | "letters"
  | "revelation";

export type BookHero = {
  category: BookHeroCategoryId;
  src: string;
  /**
   * Foco do recorte (`object-position`). A caixa do hero muda de proporção
   * (≈1:1 no telemóvel, panorâmica no desktop) e a metade de baixo dissolve-se
   * no fundo: o foco mantém o essencial da ilustração na faixa visível.
   */
  focus: string;
};

const CATEGORIES: Record<BookHeroCategoryId, { src: string; focus: string; books: readonly string[] }> = {
  creation: { src: "/hero/01-criacao.webp", focus: "50% 30%", books: ["GEN", "JOB"] },
  law: { src: "/hero/02-lei.webp", focus: "50% 20%", books: ["EXO", "LEV", "NUM", "DEU"] },
  history: {
    src: "/hero/03-historia.webp",
    focus: "50% 30%",
    books: [
      "JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI", "1CH", "2CH",
      "EZR", "NEH", "TOB", "JDT", "EST", "ESG", "1MA", "2MA",
    ],
  },
  poetry: { src: "/hero/04-poesia.webp", focus: "50% 45%", books: ["PSA", "SNG"] },
  wisdom: { src: "/hero/05-sabedoria.webp", focus: "50% 30%", books: ["PRO", "ECC", "LAM", "WIS", "SIR"] },
  prophets: {
    src: "/hero/06-profetas.webp",
    focus: "55% 50%",
    books: [
      "ISA", "JER", "LJE", "BAR", "EZK", "DAN", "DAG", "SUS", "BEL", "HOS", "JOL",
      "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL",
    ],
  },
  jesus: { src: "/hero/07-jesus.webp", focus: "50% 25%", books: ["MAT", "MRK", "LUK", "JHN"] },
  church: { src: "/hero/08-igreja.webp", focus: "50% 35%", books: ["ACT"] },
  letters: {
    src: "/hero/09-cartas.webp",
    focus: "50% 55%",
    books: [
      "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI",
      "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD",
    ],
  },
  revelation: { src: "/hero/10-revelacao.webp", focus: "50% 35%", books: ["REV"] },
};

const HERO_BY_BOOK: ReadonlyMap<string, BookHero> = new Map(
  (Object.keys(CATEGORIES) as BookHeroCategoryId[]).flatMap((category) => {
    const { src, focus, books } = CATEGORIES[category];
    return books.map((book) => [book, { category, src, focus }] as const);
  }),
);

/** Hero do livro (USFM, ex.: "PRO"); null = livro sem categoria. */
export function bookHeroFor(bookId: string): BookHero | null {
  return HERO_BY_BOOK.get(String(bookId || "").trim().toUpperCase()) ?? null;
}

const warmed = new Set<string>();

/**
 * Pré-carrega e descodifica a imagem do livro em idle, para a tela cheia a
 * mostrar de imediato (fica também na cache `biblos-hero` do service worker).
 * Não faz nada em poupança de dados nem em ligações 2G.
 */
export function warmBookHero(bookId: string): void {
  const hero = bookHeroFor(bookId);
  if (!hero || warmed.has(hero.src) || typeof Image === "undefined") return;
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "")) return;
  warmed.add(hero.src);
  const img = new Image();
  img.decoding = "async";
  img.src = hero.src;
  void img.decode?.().catch(() => {
    warmed.delete(hero.src);
  });
}

/** Todos os livros com hero (testes / pré-carregamento). */
export function bookHeroBookIds(): string[] {
  return [...HERO_BY_BOOK.keys()];
}
