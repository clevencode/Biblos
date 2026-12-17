/**
 * Normalização da voz da IA (contas puras): cada parte do áudio é pedida à
 * voz em separado e sai com um nível diferente (parte curta mais alta, frase
 * calma mais baixa…). O leitor mede o nível de cada parte e aplica um ganho
 * que leva todas ao mesmo nível — padrão ReplayGain / loudness (nível médio
 * só do que é fala: silêncios e pausas não contam), com um limitador depois
 * (no leitor) para os picos.
 */

/** Nível alvo da fala (RMS, -20 dBFS). */
export const TARGET_RMS = 0.1;
/** Ganho mínimo / máximo (-9 dB / +12 dB): nunca esmaga nem sopra ruído. */
export const MIN_GAIN = 0.35;
export const MAX_GAIN = 4;
/** Pico máximo depois do ganho (o limitador apanha o pouco que passar). */
const PEAK_CEILING = 1.4;
/** Blocos de 50 ms; abaixo de -60 dBFS é silêncio; abaixo de média -15 dB é
 *  respiração / fim de frase (gating do loudness, simplificado). */
const BLOCK_S = 0.05;
const SILENCE_POWER = 1e-6;
const RELATIVE_GATE = 10 ** (-15 / 10);

/** Pico máximo num ficheiro (sem limitador depois: nunca satura). */
export const FILE_PEAK_CEILING = 1;

/**
 * Ganho que leva o áudio (canais em PCM -1…1) ao nível alvo, com o pico
 * depois do ganho ≤ `ceiling`.
 */
export function normalizeGain(
  channels: Float32Array[],
  sampleRate: number,
  ceiling = PEAK_CEILING,
): number {
  const length = channels[0]?.length ?? 0;
  if (!length || !(sampleRate > 0)) return 1;
  const block = Math.max(1, Math.round(sampleRate * BLOCK_S));
  const powers: number[] = [];
  let peak = 0;
  for (let start = 0; start < length; start += block) {
    const end = Math.min(length, start + block);
    let sum = 0;
    for (const data of channels) {
      for (let i = start; i < end; i++) {
        const v = data[i];
        sum += v * v;
        const a = v < 0 ? -v : v;
        if (a > peak) peak = a;
      }
    }
    powers.push(sum / ((end - start) * channels.length));
  }
  const loud = powers.filter((p) => p > SILENCE_POWER);
  if (!loud.length) return 1;
  const mean = loud.reduce((a, b) => a + b, 0) / loud.length;
  const speech = loud.filter((p) => p >= mean * RELATIVE_GATE);
  const power = speech.reduce((a, b) => a + b, 0) / speech.length;
  let gain = TARGET_RMS / Math.sqrt(power);
  if (peak > 0) gain = Math.min(gain, ceiling / peak);
  return Math.min(MAX_GAIN, Math.max(MIN_GAIN, gain));
}
