/**
 * Efeitos de voz predefinidos (painel « Voix »): no máximo 3, aplicados à
 * escuta na app por Web Audio (`answerSpeech`). Só dados e contas puras —
 * filtros (equalização), compressão e reverberação — testáveis em Node.
 * O ficheiro descarregado não leva o efeito (seria preciso recodificar).
 */

export const VOICE_EFFECT_IDS = ["podcast", "clarity", "sanctuary"] as const;

export type VoiceEffectId = (typeof VOICE_EFFECT_IDS)[number];

export type EffectFilter = {
  type: "highpass" | "lowshelf" | "peaking" | "highshelf";
  frequency: number;
  Q?: number;
  /** dB (prateleiras e picos). */
  gain?: number;
};

export type EffectSpec = {
  filters: EffectFilter[];
  /** Compressão de « rádio » (densidade da voz). */
  compressor?: { threshold: number; knee: number; ratio: number; attack: number; release: number };
  /** Reverberação de sala (impulso sintético). `mix` = nível do eco. */
  reverb?: { seconds: number; decay: number; mix: number };
  /** Ganho final (dB) para compensar a compressão. */
  makeup?: number;
};

export const VOICE_EFFECTS: Record<VoiceEffectId, EffectSpec> = {
  /* Podcast: voz quente e próxima, densa e regular (padrão de rádio:
     corta graves surdos, calor nos graves, presença, compressão 3:1). */
  podcast: {
    filters: [
      { type: "highpass", frequency: 80, Q: 0.7 },
      { type: "lowshelf", frequency: 180, gain: 3 },
      { type: "peaking", frequency: 3000, Q: 1, gain: 3 },
      { type: "highshelf", frequency: 10000, gain: 1.5 },
    ],
    compressor: { threshold: -24, knee: 6, ratio: 3, attack: 0.005, release: 0.15 },
    makeup: 3,
  },
  /* Clareza: inteligível em altifalantes pequenos e com barulho (menos
     graves e « lama », mais presença e brilho). */
  clarity: {
    filters: [
      { type: "highpass", frequency: 140, Q: 0.7 },
      { type: "peaking", frequency: 300, Q: 1, gain: -2 },
      { type: "peaking", frequency: 2500, Q: 0.9, gain: 5 },
      { type: "highshelf", frequency: 7000, gain: 2.5 },
    ],
  },
  /* Santuário: leve reverberação de igreja (eco discreto, voz à frente). */
  sanctuary: {
    filters: [
      { type: "highpass", frequency: 90, Q: 0.7 },
      { type: "lowshelf", frequency: 250, gain: 1.5 },
    ],
    reverb: { seconds: 2.2, decay: 3, mix: 0.22 },
  },
};

export function isVoiceEffect(id: unknown): id is VoiceEffectId {
  return typeof id === "string" && (VOICE_EFFECT_IDS as readonly string[]).includes(id);
}

/**
 * Impulso de reverberação (estéreo): ruído com decaimento exponencial e
 * ataque suave de 10 ms. `random` injetável (testes determinísticos).
 */
export function reverbImpulse(
  seconds: number,
  decay: number,
  sampleRate: number,
  random: () => number = Math.random,
): [Float32Array, Float32Array] {
  const length = Math.max(1, Math.round(seconds * sampleRate));
  const fade = Math.max(1, Math.round(0.01 * sampleRate));
  const channel = () => {
    const data = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const envelope = (1 - i / length) ** decay * Math.min(1, i / fade);
      data[i] = (random() * 2 - 1) * envelope;
    }
    return data;
  };
  return [channel(), channel()];
}
