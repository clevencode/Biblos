/**
 * Preferências de voz da IA (painel « Voix » da gaveta): voz escolhida e
 * leitura automática das respostas novas, normalização do volume, efeito,
 * velocidade e mistura com outros sons do telemóvel. Contas puras: leitura tolerante
 * do que está guardado e nome a mostrar.
 */
import { isVoiceEffect, type VoiceEffectId } from "./voiceEffects";


/**
 * Vozes oferecidas (a 1.ª é a por omissão). Igual a `VOICE_IDS` do servidor
 * (`api/_lib/voice-core.mjs`; o teste ai-study compara).
 */
export const VOICE_IDS = ["altair", "lux", "leo", "zenith", "sal"] as const;

export type VoiceId = (typeof VOICE_IDS)[number];

export const DEFAULT_VOICE: VoiceId = VOICE_IDS[0];

export type VoicePrefs = {
  /** Voz escolhida; null = a por omissão (« altair »). */
  voice: VoiceId | null;
  /** Lê cada resposta nova assim que acaba de ser escrita. */
  autoplay: boolean;
  /** Normaliza o volume da voz (todas as partes ao mesmo nível + limitador). */
  normalize: boolean;
  /** Efeito de voz predefinido (Podcast…); null = voz como vem. */
  effect: VoiceEffectId | null;
  /** Velocidade da leitura (0,5×–2×, passos de 0,25). */
  rate: number;
  /** Tocar por cima de outros sons do telemóvel (música…) sem os pausar. */
  mix: boolean;
};

export const DEFAULT_VOICE_PREFS: VoicePrefs = {
  voice: null,
  autoplay: false,
  normalize: true,
  effect: null,
  rate: 1,
  mix: false,
};

function isVoiceId(id: string): id is VoiceId {
  return (VOICE_IDS as readonly string[]).includes(id);
}

/** Valor guardado (qualquer forma) → preferências válidas; voz que saiu da
 *  lista volta à por omissão. */
export function parseVoicePrefs(raw: unknown): VoicePrefs {
  if (!raw || typeof raw !== "object") return DEFAULT_VOICE_PREFS;
  const { voice, autoplay, normalize, effect, rate, mix } = raw as Record<string, unknown>;
  const id = typeof voice === "string" ? voice.trim().toLowerCase() : "";
  return {
    voice: isVoiceId(id) && id !== DEFAULT_VOICE ? id : null,
    autoplay: autoplay === true,
    /* Ligada por omissão (e para quem já tinha preferências guardadas). */
    normalize: normalize !== false,
    effect: isVoiceEffect(effect) ? effect : null,
    rate: speechRate(rate),
    mix: mix === true,
  };
}

/** Velocidades da barra do leitor. */
export const RATE_MIN = 0.5;
export const RATE_MAX = 2;
export const RATE_STEP = 0.25;

/** Qualquer valor → velocidade válida (no passo mais perto, 1× se inválido). */
export function speechRate(raw: unknown): number {
  const value = typeof raw === "number" ? raw : Number.NaN;
  if (!Number.isFinite(value)) return 1;
  const snapped = Math.round(value / RATE_STEP) * RATE_STEP;
  return Math.min(RATE_MAX, Math.max(RATE_MIN, snapped));
}

/** « 1× », « 1,25× » (vírgula decimal, FR e HT). */
export function rateLabel(rate: number): string {
  return `${String(speechRate(rate)).replace(".", ",")}×`;
}

/** « altair » → « Altair ». */
export function voiceName(id: string): string {
  return id ? id.charAt(0).toUpperCase() + id.slice(1) : id;
}

/** Voz efetiva (a escolhida ou a por omissão). */
export function selectedVoice(prefs: VoicePrefs): VoiceId {
  return prefs.voice ?? DEFAULT_VOICE;
}
