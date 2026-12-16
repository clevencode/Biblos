/**
 * Ditado da pergunta (🎤): grava com o microfone (MediaRecorder), pára ao
 * tocar de novo ou aos 60 s, envia a gravação ao STT e devolve o texto em
 * `onText` — o leitor revê no campo antes de enviar. Cancelar descarta a
 * gravação e o pedido em curso. O microfone é libertado sempre.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  transcribe,
  VoiceError,
  type VoiceErrorCode,
} from "../data/voiceService";
import {
  DICTATION_MAX_S,
  pickRecorderMime,
  type VoiceLanguage,
} from "../domain/voiceText";

export type DictationPhase = "idle" | "recording" | "transcribing" | "error";

/** Aviso de erro visível durante isto, depois volta ao normal. */
const ERROR_MS = 4000;
/** Gravações menores (toque acidental) são descartadas em silêncio. */
const MIN_AUDIO_BYTES = 1200;

export function dictationSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.MediaRecorder === "function" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function useDictation(
  language: VoiceLanguage,
  onText: (text: string) => void,
) {
  const [phase, setPhase] = useState<DictationPhase>("idle");
  const [error, setError] = useState<VoiceErrorCode | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const discardRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const tickRef = useRef<number | undefined>(undefined);
  const errorTimer = useRef<number | undefined>(undefined);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const release = () => {
    window.clearInterval(tickRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  };

  const fail = (code: VoiceErrorCode) => {
    setError(code);
    setPhase("error");
    window.clearTimeout(errorTimer.current);
    errorTimer.current = window.setTimeout(() => {
      setError(null);
      setPhase("idle");
    }, ERROR_MS);
  };

  const send = useCallback(
    async (audio: Blob) => {
      if (audio.size < MIN_AUDIO_BYTES) {
        setPhase("idle");
        return;
      }
      setPhase("transcribing");
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const text = await transcribe(audio, language, controller.signal);
        if (controller.signal.aborted) return;
        onTextRef.current(text);
        setPhase("idle");
      } catch (err) {
        if (controller.signal.aborted) return;
        fail(err instanceof VoiceError ? err.code : "failed");
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [language],
  );

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (recorderRef.current || abortRef.current) return;
    window.clearTimeout(errorTimer.current);
    setError(null);
    if (!dictationSupported()) return fail("unsupported");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const denied =
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "SecurityError");
      return fail(denied ? "denied" : "unsupported");
    }
    const mimeType = pickRecorderMime((mime) =>
      MediaRecorder.isTypeSupported(mime),
    );
    const recorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType } : undefined,
    );
    const chunks: Blob[] = [];
    discardRef.current = false;
    streamRef.current = stream;
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = () => {
      release();
      if (discardRef.current) {
        setPhase("idle");
        return;
      }
      void send(
        new Blob(chunks, {
          type: recorder.mimeType || mimeType || "audio/webm",
        }),
      );
    };
    const began = Date.now();
    setElapsed(0);
    tickRef.current = window.setInterval(() => {
      const seconds = (Date.now() - began) / 1000;
      setElapsed(seconds);
      if (seconds >= DICTATION_MAX_S) stop();
    }, 250);
    recorder.start();
    setPhase("recording");
  }, [send, stop]);

  /** Descarta a gravação (ou o pedido de transcrição em curso). */
  const cancel = useCallback(() => {
    discardRef.current = true;
    abortRef.current?.abort();
    abortRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    else release();
    setPhase("idle");
  }, []);

  /* Sair do ecrã: microfone e pedido largados. */
  useEffect(
    () => () => {
      discardRef.current = true;
      abortRef.current?.abort();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      release();
      window.clearTimeout(errorTimer.current);
    },
    [],
  );

  return { phase, error, elapsed, start, stop, cancel };
}
