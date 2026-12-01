import type { PassageLoadErrorKind } from "../passageLoadError";
import type { YouVersionBible, YouVersionPassage } from "../../youversion/client";

export const PASSAGE_DEFAULT_VERSE_COUNT = 24;

/** Metadados de layout da passagem (contagem de versículos, USFM). */
export type PassageLayoutSchema = {
  usfm: string;
  bookId: string;
  bookTitle: string;
  chapterId: string;
  verseCount: number;
  contentCharLength: number;
};

export type PassageViewState =
  | {
      status: "idle";
      schema: PassageLayoutSchema | null;
    }
  | {
      status: "loading";
      schema: PassageLayoutSchema;
      /** same USFM reload — keep verses visible under overlay */
      reload: boolean;
      stalePassage: YouVersionPassage | null;
    }
  | {
      status: "success";
      schema: PassageLayoutSchema;
      passage: YouVersionPassage;
      bibleId?: number | null;
      bible?: YouVersionBible | null;
    }
  | {
      status: "error";
      schema: PassageLayoutSchema;
      errorKind: PassageLoadErrorKind;
      message: string;
      /**
       * Reload do mesmo capítulo que falhou: o texto que já estava no ecrã
       * continua visível sob o erro (não destrutivo). Troca de capítulo que
       * falha → null (o texto antigo não é o capítulo pedido).
       */
      stalePassage: YouVersionPassage | null;
    };
