/**
 * Leitura autêntica de um capítulo — o que conta como « lido ».
 *
 * Padrões de medição de leitura/visualização (Medium: « read » ≥ 30 s vs
 * « view »; GA4: tempo de envolvimento só com a página em 1.º plano; Kindle
 * KENP: páginas mostradas, não abertas):
 *  - TEMPO ATIVO, não tempo aberto: só conta com o ecrã visível e o leitor a
 *    interagir há pouco (scroll/toque/tecla) ou com o áudio do capítulo a
 *    tocar; parado mais de IDLE_MS, o relógio pára (app esquecida aberta não
 *    conta).
 *  - LIMIAR PROPORCIONAL ao capítulo: 30 % do tempo estimado de leitura,
 *    entre 8 s e 60 s — Salmo 117 qualifica-se em segundos, Salmo 119 não
 *    com um olhar.
 *  - PROVA DE PERCURSO: chegou ao fim do capítulo (último versículo visível)
 *    ou ficou ativo ≥ 80 % do tempo estimado (leitura lenta sem chegar ao fim
 *    também é leitura).
 * Folhear, saltar por referências ou avançar capítulos sem ler fica como
 * « aberto » (histórico de navegação), nunca como « lido ».
 */

export const IDLE_MS = 90_000;
export const MIN_READ_MS = 8_000;
export const MAX_READ_MS = 60_000;
const THRESHOLD_SHARE = 0.3;
const FULL_SHARE = 0.8;
/** Passo máximo contado de uma vez (o relógio não salta com o ecrã suspenso). */
const MAX_STEP_MS = 5_000;

/**
 * Teto do tempo ativo de UMA visita (padrão KENP: o que conta tem teto por
 * título): 3× o tempo estimado (o áudio é mais lento que a leitura silenciosa,
 * e o estudo demora), nunca menos de 10 min. O ecrã esquecido aberto com
 * toques ocasionais não infla os minutos.
 */
export const MIN_VISIT_CAP_MS = 10 * 60_000;
const VISIT_CAP_FACTOR = 3;

export function visitCapMs(estimatedMs: number): number {
  const est = Number.isFinite(estimatedMs) && estimatedMs > 0 ? estimatedMs : 0;
  return Math.max(MIN_VISIT_CAP_MS, est * VISIT_CAP_FACTOR);
}

/** Tempo ativo mínimo para um capítulo com `estimatedMs` de leitura. */
export function readThresholdMs(estimatedMs: number): number {
  const est = Number.isFinite(estimatedMs) && estimatedMs > 0 ? estimatedMs : MAX_READ_MS;
  return Math.min(MAX_READ_MS, Math.max(MIN_READ_MS, est * THRESHOLD_SHARE));
}

export function isQualifiedRead(input: {
  activeMs: number;
  estimatedMs: number;
  reachedEnd: boolean;
}): boolean {
  if (input.activeMs < readThresholdMs(input.estimatedMs)) return false;
  return input.reachedEnd || input.activeMs >= input.estimatedMs * FULL_SHARE;
}

export type EngagementSignals = {
  /** Documento visível (`visibilityState === "visible"`) e leitor em ecrã. */
  visible: boolean;
  /** Última interação do utilizador (ms epoch). */
  lastInteractionAt: number;
  /** Áudio deste capítulo a tocar (ouvir também é ler). */
  listening: boolean;
};

/**
 * Relógio de tempo ativo de UMA visita a um capítulo (puro, testável): cada
 * `tick` soma o tempo desde o anterior só se a visita estava ativa.
 */
export class EngagementClock {
  activeMs = 0;
  reachedEnd = false;
  listenedMs = 0;
  private lastTick: number;
  private readonly capMs: number;

  constructor(now: number, estimatedMs = 0) {
    this.lastTick = now;
    this.capMs = visitCapMs(estimatedMs);
  }

  tick(now: number, signals: EngagementSignals): void {
    const step = Math.min(MAX_STEP_MS, Math.max(0, now - this.lastTick), Math.max(0, this.capMs - this.activeMs));
    this.lastTick = now;
    if (!signals.visible && !signals.listening) return;
    const idle = now - signals.lastInteractionAt > IDLE_MS;
    if (signals.listening) {
      this.activeMs += step;
      this.listenedMs += step;
    } else if (!idle) {
      this.activeMs += step;
    }
  }

  qualified(estimatedMs: number): boolean {
    return isQualifiedRead({ activeMs: this.activeMs, estimatedMs, reachedEnd: this.reachedEnd });
  }

  /** Modo dominante da visita. */
  via(): "listen" | "read" {
    return this.listenedMs * 2 > this.activeMs ? "listen" : "read";
  }
}
