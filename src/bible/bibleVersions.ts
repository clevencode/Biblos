import {
  readReadingPrefs,
  writeReadingPrefs,
} from "./bibleCatalogRepository";

export type BibleTextVersionId = "s21" | "ht98" | "apoc";

export type BibleVersionDef = {
  id: BibleTextVersionId;
  abbreviation: string;
  title: string;
  languageCode: string;
  /** Crédito do texto (secção « À propos » do perfil). */
  copyright: string;
  /** Texto num JSON local dos assets (HT98, Apocryphes); S21 usa o catálogo offline. */
  localJson: boolean;
  /** Tem índice de pesquisa por palavra. */
  searchable: boolean;
  /** Filtros de âmbito da pesquisa (pills), além de « livro atual ». */
  searchScopes: readonly SearchTestamentScope[];
};

export type SearchTestamentScope = "nt" | "dc" | "ot";

export const BIBLE_TEXT_VERSIONS: readonly BibleVersionDef[] = [
  {
    id: "s21",
    abbreviation: "S21",
    title: "Segond 21",
    languageCode: "fr",
    copyright: "© 2007 Société Biblique de Genève",
    localJson: false,
    searchable: true,
    searchScopes: ["nt", "ot"],
  },
  {
    id: "ht98",
    abbreviation: "HAT98",
    title: "1998 Haïtienne",
    languageCode: "ht",
    copyright: "© 1998 Société Biblique Haïtienne",
    localJson: true,
    searchable: true,
    searchScopes: ["nt", "dc", "ot"],
  },
  {
    id: "apoc",
    abbreviation: "APOC",
    title: "Apocryphes",
    languageCode: "fr",
    copyright: "Le Livre d'Hénoch, trad. F. Martin et al., Letouzey et Ané, 1906",
    localJson: true,
    searchable: true,
    /* Livros fora do cânon: sem testamentos. */
    searchScopes: [],
  },
] as const;

export function isBibleTextVersionId(value: unknown): value is BibleTextVersionId {
  return value === "s21" || value === "ht98" || value === "apoc";
}

export function readBibleTextVersionPref(): BibleTextVersionId {
  const prefs = readReadingPrefs();
  if (String(prefs.textVersion || "") === "sg1910") return "s21";
  return isBibleTextVersionId(prefs.textVersion) ? prefs.textVersion : "s21";
}

/** Grava a versão bíblica nas prefs do leitor (idioma UI segue via notifyUiLocale). */
export function writeBibleTextVersionPref(versionId: BibleTextVersionId): void {
  const prefs = readReadingPrefs();
  writeReadingPrefs({ ...prefs, textVersion: versionId });
}

export function bibleVersionDef(id: BibleTextVersionId): BibleVersionDef {
  return BIBLE_TEXT_VERSIONS.find((v) => v.id === id) ?? BIBLE_TEXT_VERSIONS[0]!;
}

/** Título da versão (« Segond 21 », « 1998 Haïtienne »); desconhecida → S21. */
export function bibleVersionTitle(versionId: string): string {
  return (
    BIBLE_TEXT_VERSIONS.find((version) => version.id === versionId)?.title ??
    "Segond 21"
  );
}
