import type { PassageLoadErrorKind } from "../passageLoadError";
import type { YouVersionBible, YouVersionPassage } from "../../youversion/client";
import { schemasSamePassage } from "./schema";
import type { PassageLayoutSchema, PassageViewState } from "./types";

export type PassageReducerAction =
  | { type: "RESET" }
  | {
      type: "NAVIGATE";
      schema: PassageLayoutSchema;
    }
  | {
      type: "RESOLVE_OK";
      schema: PassageLayoutSchema;
      passage: YouVersionPassage;
      bibleId?: number | null;
      bible?: YouVersionBible | null;
    }
  | {
      type: "RESOLVE_ERR";
      schema: PassageLayoutSchema;
      errorKind: PassageLoadErrorKind;
      message: string;
    };

export const initialPassageViewState: PassageViewState = { status: "idle", schema: null };

function previousPassage(state: PassageViewState): YouVersionPassage | null {
  if (state.status === "success") return state.passage;
  if (state.status === "loading" || state.status === "error") return state.stalePassage;
  return null;
}

export function passageReducer(
  state: PassageViewState,
  action: PassageReducerAction,
): PassageViewState {
  switch (action.type) {
    case "RESET":
      return { status: "idle", schema: null };
    case "NAVIGATE": {
      const { schema } = action;
      const stale = previousPassage(state);
      /** Mesmo USFM = reload; caso contrário troca de capítulo com texto antigo sob a barra. */
      const reload =
        Boolean(stale) &&
        Boolean(state.schema) &&
        schemasSamePassage(state.schema!, schema);
      return {
        status: "loading",
        schema,
        reload,
        /** Mantém versos visíveis → evita CLS; a barra no topbar é o sinal de carga. */
        stalePassage: stale,
      };
    }
    case "RESOLVE_OK":
      return {
        status: "success",
        schema: action.schema,
        passage: action.passage,
        bibleId: action.bibleId,
        bible: action.bible,
      };
    case "RESOLVE_ERR":
      return {
        status: "error",
        schema: action.schema,
        errorKind: action.errorKind,
        message: action.message,
        stalePassage:
          state.status === "loading" && state.reload ? state.stalePassage : null,
      };
    default:
      return state;
  }
}

export function displayPassageFromViewState(state: PassageViewState): YouVersionPassage | null {
  if (state.status === "success") return state.passage;
  if (state.status === "loading" || state.status === "error") return state.stalePassage;
  return null;
}

export function isPassageLoading(state: PassageViewState): boolean {
  return state.status === "loading";
}

export function passageViewStateSchema(state: PassageViewState): PassageLayoutSchema | null {
  return state.schema;
}
