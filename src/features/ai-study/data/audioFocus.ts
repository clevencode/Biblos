/**
 * Convivência da voz da IA com outros sons do telemóvel (preferência
 * « Jouer avec les autres sons », `mix`):
 *
 * - desligada (por omissão): a voz pede o foco de áudio — a música de outra
 *   app pausa (ou baixa) enquanto a IA fala e volta a seguir; se outra app
 *   tomar o foco (chamada, música), a voz pausa (e retoma depois de uma
 *   perda passageira);
 * - ligada: a voz não pede o foco e toca por cima dos outros sons.
 *
 * APK: plugin nativo do projeto `AudioFocus` (o WebView não gere o foco de
 * forma fiável). Web: Audio Session API onde existe (Safari/iOS 17+:
 * « playback » interrompe os outros sons, « ambient » mistura); nos outros
 * browsers fica o comportamento do browser.
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type FocusChange = "loss" | "lossTransient" | "duck" | "gain";

type AudioFocusPlugin = {
  request(): Promise<{ granted: boolean }>;
  abandon(): Promise<void>;
  addListener(
    event: "focusChange",
    listener: (data: { state: FocusChange }) => void,
  ): Promise<PluginListenerHandle>;
};

const AudioFocus = registerPlugin<AudioFocusPlugin>("AudioFocus");

const native = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

let held = false;
let subscribed = false;

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

/** Web: tipo da sessão de áudio (só onde a API existe). */
function webSession(mix: boolean): void {
  const session = (navigator as AudioSessionNavigator).audioSession;
  if (!session) return;
  try {
    session.type = mix ? "ambient" : "playback";
  } catch {
    /* tipo recusado: fica o do browser */
  }
}

/**
 * A voz vai tocar: com `mix` desligado pede o foco (uma vez enquanto o
 * tiver); ligado, larga-o se o tinha. `onChange` recebe as mudanças de foco
 * vindas de outras apps (só APK).
 */
export function holdAudioFocus(mix: boolean, onChange: (state: FocusChange) => void): void {
  if (!native()) {
    if (typeof navigator !== "undefined") webSession(mix);
    return;
  }
  if (!subscribed) {
    subscribed = true;
    void AudioFocus.addListener("focusChange", ({ state }) => onChange(state)).catch(() => {
      subscribed = false;
    });
  }
  if (mix) {
    releaseAudioFocus();
    return;
  }
  if (held) return;
  held = true;
  void AudioFocus.request()
    .then(({ granted }) => {
      held = granted;
    })
    .catch(() => {
      held = false;
    });
}

/**
 * Outra app tomou o foco de vez (perda aceite pelo leitor): o próximo
 * « tocar » volta a pedi-lo. Uma perda ignorada (o próprio WebView a pedir o
 * foco) não passa por aqui — pedir outra vez seria lutar com ele.
 */
export function markAudioFocusLost(): void {
  held = false;
}

/** A voz parou (fim, parar, pausa longa): devolve o foco aos outros sons. */
export function releaseAudioFocus(): void {
  if (!native() || !held) return;
  held = false;
  void AudioFocus.abandon().catch(() => {});
}
