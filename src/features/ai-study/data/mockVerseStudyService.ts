/**
 * Serviço MOCK do estudo com IA (MVP de UI): respostas fixas para algumas
 * passagens-exemplo e uma resposta genérica para as restantes. Troca-se pela
 * IA na cloud sem tocar na UI (mesma porta `VerseStudyService`).
 */
import { CANON_BOOKS } from "../../../youversion/canon";
import type {
  OriginalLanguage,
  VerseStudyAnswer,
  VerseStudyInsight,
  VerseStudyRequest,
  VerseStudyService,
} from "../domain/types";

const CANON_BY_ID = new Map(CANON_BOOKS.map((book) => [book.id, book]));

/** Hebraico no AT (Daniel/Esdras têm partes em aramaico — fora do MVP), grego no NT. */
export function originalLanguageFor(bookId: string): OriginalLanguage {
  return CANON_BY_ID.get(bookId.toUpperCase())?.testament === "nt"
    ? "greek"
    : "hebrew";
}

export function studyReferenceLabel(request: VerseStudyRequest): string {
  const title =
    CANON_BY_ID.get(request.bookId.toUpperCase())?.title ?? request.bookId;
  const verses = [...request.verses].sort((a, b) => a - b);
  const first = verses[0];
  const last = verses[verses.length - 1];
  const range =
    first == null ? "" : first === last ? `.${first}` : `.${first}-${last}`;
  return `${title} ${request.chapterId}${range}`;
}

type Sample = Omit<VerseStudyInsight, "reference" | "generic"> & {
  /** Resposta-exemplo à pergunta livre (mostra como a IA responderia). */
  answer?: VerseStudyAnswer;
};

/** Chave = livro.capítulo.1.º versículo. */
const SAMPLES: Record<string, Sample> = {
  "GEN.30.4": {
    language: "hebrew",
    words: [
      {
        original: "שִׁפְחָה",
        transliteration: "shiphḥah",
        strong: "H8198",
        gloss: "servante — esclave attachée à la maîtresse de maison",
      },
      {
        original: "לְאִשָּׁה",
        transliteration: "le-ishah",
        strong: "H802",
        gloss:
          "pour femme — un statut d’épouse secondaire, pas un simple service",
      },
      {
        original: "בִּלְהָה",
        transliteration: "Bilhah",
        strong: "H1090",
        gloss: "Bilha — servante donnée à Rachel par Laban",
      },
    ],
    historical:
      "Récit patriarcal (vers le IIe millénaire av. J.-C.) situé à Harân, chez Laban. Jacob a épousé les deux sœurs, Léa et Rachel ; Léa a déjà quatre fils, Rachel aucun.",
    cultural:
      "Une épouse stérile pouvait obtenir une descendance par sa servante : le Code d’Hammurabi (§ 144-146) et des contrats de Nuzi encadrent cette pratique. L’enfant né « sur les genoux » de la maîtresse (v. 3) lui revenait légalement.",
    questions: [
      {
        question: "Rachel répète-t-elle l’histoire de Saraï et d’Agar ?",
        refs: [{ label: "Genèse 16.2-3", usfm: "GEN.16.2" }],
      },
      {
        question:
          "Pourquoi les noms des fils de Bilha parlent-ils de la rivalité avec Léa ?",
        refs: [{ label: "Genèse 30.6-8", usfm: "GEN.30.6" }],
      },
      {
        question: "Que devient Bilha plus tard dans le récit ?",
        refs: [{ label: "Genèse 35.22", usfm: "GEN.35.22" }],
      },
    ],
    related: [
      { label: "Genèse 29.29", usfm: "GEN.29.29" },
      { label: "Genèse 50.23", usfm: "GEN.50.23" },
      { label: "Genèse 16.2", usfm: "GEN.16.2" },
    ],
    answer: {
      text: [
        "Un geste légal, pas un caprice. Rachel, sans enfant, donne sa servante Bilha (בִּלְהָה) à Jacob « pour femme » (לְאִשָּׁה). Au Proche-Orient ancien, c’était une solution reconnue : une épouse stérile obtenait une descendance par sa servante (שִׁפְחָה), et l’enfant lui était légalement attribué.",
        "Un écho troublant. Saraï avait fait exactement la même chose avec Agar — et la tension avait suivi. Le récit laisse le lecteur comparer : la même solution humaine, la même rivalité au foyer.",
        "« Sur mes genoux » (v. 3) est un rite d’adoption : on le retrouve quand Joseph reçoit les enfants de Makir. Les fils de Bilha, Dan et Nephthali, seront ainsi « les fils de Rachel ».",
        "Piste : lisez les noms que Rachel leur donne (v. 6-8). Que révèlent-ils de son cœur ?",
      ].join("\n\n"),
      refs: [
        { label: "Genèse 16.2-3", usfm: "GEN.16.2" },
        { label: "Genèse 29.29", usfm: "GEN.29.29" },
        { label: "Genèse 50.23", usfm: "GEN.50.23" },
        { label: "Genèse 30.6-8", usfm: "GEN.30.6" },
      ],
    },
  },
  "JHN.3.16": {
    language: "greek",
    words: [
      {
        original: "ἠγάπησεν",
        transliteration: "ēgapēsen",
        strong: "G25",
        gloss: "aimer d’un amour qui se donne (agapaō)",
      },
      {
        original: "κόσμον",
        transliteration: "kosmon",
        strong: "G2889",
        gloss: "le monde ordonné — ici, l’humanité qui s’oppose à Dieu",
      },
      {
        original: "μονογενῆ",
        transliteration: "monogenē",
        strong: "G3439",
        gloss: "unique en son genre, sans équivalent",
      },
    ],
    historical:
      "Dialogue nocturne avec Nicodème, pharisien et membre du Sanhédrin, à Jérusalem (vers 27-30 ap. J.-C.). L’évangile de Jean est rédigé plus tard (vers 90) pour des communautés déjà sorties de la synagogue.",
    cultural:
      "Venir « de nuit » protège la réputation d’un maître respecté ; pour Jean, la nuit est aussi un symbole (3.19-21). « Le serpent élevé » (3.14) renvoie à un récit que tout auditeur juif connaissait.",
    questions: [
      {
        question:
          "Pourquoi Jean rattache-t-il ce verset au serpent de bronze du désert ?",
        refs: [
          { label: "Nombres 21.8-9", usfm: "NUM.21.8" },
          { label: "Jean 3.14", usfm: "JHN.3.14" },
        ],
      },
      {
        question:
          "Que veut dire « aimer le monde » quand ce même monde est appelé à ne pas être aimé ?",
        refs: [{ label: "1 Jean 2.15", usfm: "1JN.2.15" }],
      },
    ],
    related: [
      { label: "Romains 5.8", usfm: "ROM.5.8" },
      { label: "1 Jean 4.9", usfm: "1JN.4.9" },
      { label: "Genèse 22.2", usfm: "GEN.22.2" },
    ],
  },
  "GEN.1.1": {
    language: "hebrew",
    words: [
      {
        original: "בְּרֵאשִׁית",
        transliteration: "bereshit",
        strong: "H7225",
        gloss: "au commencement, en tête",
      },
      {
        original: "בָּרָא",
        transliteration: "bara",
        strong: "H1254",
        gloss: "créer — verbe réservé à Dieu dans la Bible hébraïque",
      },
      {
        original: "אֱלֹהִים",
        transliteration: "Elohim",
        strong: "H430",
        gloss: "Dieu — forme plurielle, verbe au singulier",
      },
    ],
    historical:
      "Texte d’ouverture de la Torah ; sa forme finale est souvent située à l’époque de l’exil ou du retour (VIe-Ve s. av. J.-C.), face aux récits de création babyloniens.",
    cultural:
      "Là où les mythes voisins font naître le monde d’un combat entre dieux, ce récit présente un Dieu unique qui crée par la parole ; soleil et lune ne sont plus des divinités, mais des « luminaires ».",
    questions: [
      {
        question: "Pourquoi Jean ouvre-t-il son évangile avec les mêmes mots ?",
        refs: [{ label: "Jean 1.1-3", usfm: "JHN.1.1" }],
      },
      {
        question:
          "Que dit le verbe « bara » de la différence entre Dieu et ce qu’il crée ?",
        refs: [{ label: "Ésaïe 45.18", usfm: "ISA.45.18" }],
      },
    ],
    related: [
      { label: "Psaume 33.6", usfm: "PSA.33.6" },
      { label: "Hébreux 11.3", usfm: "HEB.11.3" },
    ],
  },
  "PSA.23.1": {
    language: "hebrew",
    words: [
      {
        original: "יְהוָה",
        transliteration: "YHWH",
        strong: "H3068",
        gloss: "le Nom propre de Dieu (l’Éternel)",
      },
      {
        original: "רֹעִי",
        transliteration: "ro‘i",
        strong: "H7462",
        gloss: "mon berger — celui qui fait paître",
      },
      {
        original: "אֶחְסָר",
        transliteration: "eḥsar",
        strong: "H2637",
        gloss: "manquer, être privé",
      },
    ],
    historical:
      "Psaume attribué à David, lui-même berger avant d’être roi. Au Proche-Orient ancien, « berger » est aussi un titre royal.",
    cultural:
      "Le berger marche devant le troupeau, connaît chaque bête et cherche l’eau et l’herbe dans un pays aride ; l’onction d’huile soignait les brebis et honorait un invité.",
    questions: [
      {
        question:
          "Que change le fait que Jésus reprenne l’image du berger pour lui-même ?",
        refs: [
          { label: "Jean 10.11", usfm: "JHN.10.11" },
          { label: "Ézéchiel 34.11", usfm: "EZK.34.11" },
        ],
      },
    ],
    related: [
      { label: "Ésaïe 40.11", usfm: "ISA.40.11" },
      { label: "1 Pierre 5.4", usfm: "1PE.5.4" },
    ],
  },
};

function sampleKey(request: VerseStudyRequest): string {
  const first = Math.min(...request.verses);
  return `${request.bookId.toUpperCase()}.${request.chapterId}.${first}`;
}

/** Estudo genérico (sem amostra): guia de investigação honesto, sem inventar. */
function genericInsight(request: VerseStudyRequest): VerseStudyInsight {
  const language = originalLanguageFor(request.bookId);
  const reference = studyReferenceLabel(request);
  return {
    reference,
    language,
    words: [],
    historical:
      "Pour situer ce passage : qui l’écrit, à qui, quand et dans quelle situation ? Le début du livre et ses premiers chapitres donnent souvent ces indices.",
    cultural:
      "Repérez les objets, les métiers, les fêtes ou les coutumes mentionnés : ce qui était évident pour les premiers lecteurs peut nous échapper.",
    questions: [
      {
        question: `Quel mot de ${reference} se répète ou surprend ?`,
        refs: [],
      },
      {
        question: "Que se passe-t-il juste avant et juste après ce passage ?",
        refs: [],
      },
    ],
    related: [],
    generic: true,
  };
}

const LATENCY_MS = 650;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function mockStudyInsight(
  request: VerseStudyRequest,
): VerseStudyInsight {
  if (!request.verses.length) throw new Error("Aucun verset sélectionné.");
  const sample = SAMPLES[sampleKey(request)];
  if (!sample) return genericInsight(request);
  const { answer: _answer, ...insight } = sample;
  return {
    ...insight,
    reference: studyReferenceLabel(request),
    generic: false,
  };
}

export function mockStudyAnswer(
  request: VerseStudyRequest,
  question: string,
): VerseStudyAnswer {
  const sampleAnswer = SAMPLES[sampleKey(request)]?.answer;
  if (sampleAnswer) return sampleAnswer;
  const reference = studyReferenceLabel(request);
  const insight = mockStudyInsight(request);
  return {
    text: `Bonne piste. Pour « ${question.trim()} », relisez ${reference} dans son contexte, puis comparez avec les passages ci-dessous : qu’est-ce qui se répète, qu’est-ce qui change ? (Réponse de démonstration — l’IA n’est pas encore connectée.)`,
    refs: insight.related.slice(0, 3),
  };
}

export const mockVerseStudyService: VerseStudyService = {
  demo: true,
  async study(request) {
    await wait(LATENCY_MS);
    return mockStudyInsight(request);
  },
  async ask(request, question) {
    await wait(LATENCY_MS);
    return mockStudyAnswer(request, question);
  },
};
