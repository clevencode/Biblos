/**
 * Preferências de voz da IA (painel « Voix » da gaveta): voz escolhida e
 * leitura automática das respostas novas, normalização do volume e efeito. Contas puras: leitura tolerante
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
};

export const DEFAULT_VOICE_PREFS: VoicePrefs = {
  voice: null,
  autoplay: false,
  normalize: true,
  effect: null,
};

function isVoiceId(id: string): id is VoiceId {
  return (VOICE_IDS as readonly string[]).includes(id);
}

/** Valor guardado (qualquer forma) → preferências válidas; voz que saiu da
 *  lista volta à por omissão. */
export function parseVoicePrefs(raw: unknown): VoicePrefs {
  if (!raw || typeof raw !== "object") return DEFAULT_VOICE_PREFS;
  const { voice, autoplay, normalize, effect } = raw as Record<string, unknown>;
  const id = typeof voice === "string" ? voice.trim().toLowerCase() : "";
  return {
    voice: isVoiceId(id) && id !== DEFAULT_VOICE ? id : null,
    autoplay: autoplay === true,
    /* Ligada por omissão (e para quem já tinha preferências guardadas). */
    normalize: normalize !== false,
    effect: isVoiceEffect(effect) ? effect : null,
  };
}

/** « altair » → « Altair ». */
export function voiceName(id: string): string {
  return id ? id.charAt(0).toUpperCase() + id.slice(1) : id;
}

/** Voz efetiva (a escolhida ou a por omissão). */
export function selectedVoice(prefs: VoicePrefs): VoiceId {
  return prefs.voice ?? DEFAULT_VOICE;
}
