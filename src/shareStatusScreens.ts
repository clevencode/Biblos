/**
 * Várias telas de citação no mesmo editor (como áreas de trabalho): cada uma
 * tem o seu texto, estilo e foto. Só a lista e a tela à vista, sem interface.
 */
import type { StatusAnchor, StatusContent, StatusMarker, StatusStyle } from "./shareStatusLayout";
import type { StatusPhoto } from "./shareStatusPhoto";

/** Teto = ficheiros que o Chrome aceita numa só partilha. */
export const STATUS_SCREENS_MAX = 10;

export type StatusScreen = {
  id: number;
  text: string;
  style: StatusStyle;
  photo: StatusPhoto | null;
  /** Parte da foto à vista (0–1). */
  focus: number;
  /** Âncora visual do topo; a categoria guarda-se ao trocar de âncora. */
  anchor: StatusAnchor;
  category: string;
  /** Título: desligar esconde-o sem apagar o que lá está. */
  headingOn: boolean;
  heading: string;
  marker: StatusMarker;
};

export type StatusDeck = {
  /** Nunca vazia, na ordem em que se partilham. */
  screens: StatusScreen[];
  /** `id` da tela à vista. */
  current: number;
};

let lastId = 0;

function insertAt(screens: readonly StatusScreen[], at: number, screen: StatusScreen): StatusScreen[] {
  return [...screens.slice(0, at), screen, ...screens.slice(at)];
}

export function createDeck(text: string, style: StatusStyle): StatusDeck {
  const screen: StatusScreen = {
    id: ++lastId,
    text,
    style,
    photo: null,
    focus: 0.5,
    anchor: "none",
    category: "",
    headingOn: false,
    heading: "",
    marker: "none",
  };
  return { screens: [screen], current: screen.id };
}

export function currentScreen(deck: StatusDeck): StatusScreen {
  return deck.screens.find((s) => s.id === deck.current) ?? deck.screens[0]!;
}

export function patchScreen(deck: StatusDeck, id: number, patch: Partial<Omit<StatusScreen, "id">>): StatusDeck {
  return { ...deck, screens: deck.screens.map((s) => (s.id === id ? { ...s, ...patch } : s)) };
}

/** Tela nova a seguir à atual: mesmo aspeto, sem as palavras nem a foto. */
export function addScreen(deck: StatusDeck): StatusDeck {
  if (deck.screens.length >= STATUS_SCREENS_MAX) return deck;
  const from = currentScreen(deck);
  const next: StatusScreen = { ...from, id: ++lastId, text: "", heading: "", photo: null, focus: 0.5 };
  const at = deck.screens.indexOf(from) + 1;
  return { screens: insertAt(deck.screens, at, next), current: next.id };
}

/** Tira uma tela (a última que resta fica); se era a atual, passa à vizinha. */
export function removeScreen(deck: StatusDeck, id: number): StatusDeck {
  const at = deck.screens.findIndex((s) => s.id === id);
  if (at < 0 || deck.screens.length < 2) return deck;
  const screens = deck.screens.filter((s) => s.id !== id);
  const current = deck.current === id ? screens[Math.min(at, screens.length - 1)]!.id : deck.current;
  return { screens, current };
}

/** Desfaz `removeScreen`: a tela volta ao seu lugar e fica à vista. */
export function restoreScreen(deck: StatusDeck, screen: StatusScreen, at: number): StatusDeck {
  return { screens: insertAt(deck.screens, at, screen), current: screen.id };
}

export function screenContent(s: StatusScreen): StatusContent {
  return { anchor: s.anchor, category: s.category, title: s.headingOn ? s.heading : "", text: s.text, marker: s.marker };
}

/** Sem título nem texto: não se partilha. */
export function isScreenEmpty(s: StatusScreen): boolean {
  const { title, text } = screenContent(s);
  return !title.trim() && !text.trim();
}
