/**
 * Preferências de voz da IA (painel « Voix » da gaveta): voz escolhida e
 * leitura automática das respostas novas. Contas puras: leitura tolerante
 * do que está guardado, nome a mostrar, lista de vozes.
 */

/** Voz do servidor quando o leitor não escolheu nenhuma. */
export const DEFAULT_VOICE = "eve";

export type VoicePrefs = {
  /** Id da voz escolhida; null = a do servidor (« eve »). */
  voice: string | null;
  /** Lê cada resposta nova assim que acaba de ser escrita. */
  autoplay: boolean;
};

export const DEFAULT_VOICE_PREFS: VoicePrefs = { voice: null, autoplay: false };

export type VoiceOption = { id: string; name: string };

/**
 * Catálogo documentado da xAI (GET /v1/tts/voices): reserva quando a lista
 * ao vivo não chega (offline, serviço em baixo).
 */
export const FALLBACK_VOICE_IDS = [
  "ara",
  "atlas",
  "altair",
  "carina",
  "castor",
  "celeste",
  "cosmo",
  "eve",
  "helios",
  "helix",
  "iris",
  "kepler",
  "leo",
  "lumen",
  "luna",
  "lux",
  "naksh",
  "orion",
  "perseus",
  "rex",
  "rigel",
  "sal",
  "sirius",
  "ursa",
  "zagan",
  "zenith",
] as const;

const VOICE_ID = /^[a-z0-9_-]{1,64}$/;

/** Valor guardado (qualquer forma) → preferências válidas. */
export function parseVoicePrefs(raw: unknown): VoicePrefs {
  if (!raw || typeof raw !== "object") return DEFAULT_VOICE_PREFS;
  const { voice, autoplay } = raw as Record<string, unknown>;
  const id = typeof voice === "string" ? voice.trim().toLowerCase() : "";
  return {
    voice: VOICE_ID.test(id) ? id : null,
    autoplay: autoplay === true,
  };
}

/** « eve » → « Eve ». */
export function voiceName(id: string): string {
  return id ? id.charAt(0).toUpperCase() + id.slice(1) : id;
}

/** Voz efetiva (a escolhida ou a por omissão). */
export function selectedVoice(prefs: VoicePrefs): string {
  return prefs.voice ?? DEFAULT_VOICE;
}

/**
 * Lista do painel: a do servidor (ou a reserva), por nome, sempre com a voz
 * escolhida (mesmo que tenha saído do catálogo).
 */
export function voiceOptions(
  live: readonly VoiceOption[] | null,
  chosen: string,
): VoiceOption[] {
  const base: VoiceOption[] = live?.length
    ? live.map((v) => ({ id: v.id, name: v.name || voiceName(v.id) }))
    : FALLBACK_VOICE_IDS.map((id) => ({ id, name: voiceName(id) }));
  const list = base.some((v) => v.id === chosen)
    ? base
    : [...base, { id: chosen, name: voiceName(chosen) }];
  return [...list].sort((a, b) => a.name.localeCompare(b.name));
}
