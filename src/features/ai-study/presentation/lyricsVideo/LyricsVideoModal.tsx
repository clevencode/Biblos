/**
 * Vídeo-letra de uma resposta (Statut WhatsApp): ecrã único e mínimo.
 * - Cabeçalho: ✕ + título.
 * - Pré-visualização 9:16 (canvas ligado a um <audio> escondido, desenhada a
 *   cada imagem com `renderLyricsFrame`) com um só botão ▶/⏸ no canto.
 * - « Partager la vidéo »: gera o vídeo no aparelho (progresso no botão) e
 *   abre a partilha do sistema; sem partilha de ficheiros → transferência.
 *   Se o browser exigir um toque recente, o vídeo fica pronto e o mesmo
 *   botão partilha logo.
 * O vídeo cobre a resposta inteira (dura o áudio todo): narrada de novo pela
 * voz escolhida, parte a parte (progresso « 2/5 »), com marcas de tempo
 * quando a voz as dá; as partes juntam-se num só mp3.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUiLocale } from "../../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../../components/YvIcon";
import { useBackLayer } from "../../../../hooks/useBackLayer";
import { synthesizeTimed, VoiceError } from "../../data/voiceService";
import { readVoicePrefs } from "../../data/voiceSettings";
import { selectedVoice } from "../../domain/voicePrefs";
import { voiceErrorKey, type VoiceLanguage } from "../../domain/voiceText";
import { joinMp3, mediaFileName } from "../../domain/audioJoin";
import {
  parseTimestampsToLines,
  shiftLines,
  videoChunks,
  type LyricLine,
} from "../../domain/lyricsLines";
import {
  canShareMedia,
  downloadInBrowser,
  mediaType,
  saveMediaFile,
  shareMediaFile,
  type SavedMedia,
} from "../../data/mediaFiles";
import { stopAnswerSpeech } from "../answerSpeech";
import { loadLyricsFonts, renderLyricsFrame } from "./renderLyricsFrame";
import {
  decodeVoice,
  exportLyricsVideo,
  videoExportMode,
  videoExtension,
  type VideoExportMode,
} from "./videoExporter";

type Props = {
  /** Resposta inteira (o vídeo cobre-a toda). */
  text: string;
  language: VoiceLanguage;
  /** Pergunta (nome do ficheiro). */
  title: string;
  /** Referência bíblica da conversa (pílula no topo), se houver. */
  reference?: string | null;
  onClose: () => void;
};

type Voice =
  | { phase: "preparing"; done: number; total: number }
  | { phase: "ready"; url: string; blob: Blob; lines: LyricLine[]; duration: number }
  | { phase: "error"; message: string };

type Making =
  | { phase: "idle" }
  | { phase: "working"; progress: number }
  | { phase: "ready"; file: SavedMedia }
  | { phase: "done"; message: string }
  | { phase: "error"; message: string };

/** Resolução interna da pré-visualização (CSS escala para o ecrã). */
const PREVIEW_W = 720;
const PREVIEW_H = 1280;

export function LyricsVideoModal({ text, language, title, reference, onClose }: Props) {
  const { t } = useUiLocale();
  const chunks = useMemo(() => videoChunks(text), [text]);
  const [voice, setVoice] = useState<Voice>({ phase: "preparing", done: 0, total: 1 });
  const [mode, setMode] = useState<VideoExportMode | null | undefined>(undefined);
  const [making, setMaking] = useState<Making>({ phase: "idle" });
  const [playing, setPlaying] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const exportAbort = useRef<AbortController | null>(null);

  /* Escape / voltar (Android, navegador) fecham só este ecrã (camada de cima). */
  useBackLayer(true, onClose);

  /* Voz da resposta inteira, parte a parte (marcas de tempo deslocadas pela
     duração das partes anteriores) + fontes; depois um só mp3. */
  useEffect(() => {
    const controller = new AbortController();
    let url = "";
    setVoice({ phase: "preparing", done: 0, total: chunks.length || 1 });
    void (async () => {
      try {
        if (!chunks.length) throw new VoiceError("empty");
        const fonts = loadLyricsFonts();
        const voiceId = selectedVoice(readVoicePrefs());
        const parts: Uint8Array[] = [];
        const lines: LyricLine[] = [];
        let offset = 0;
        for (const chunk of chunks) {
          const { audio, marks } = await synthesizeTimed(chunk, language, voiceId, controller.signal);
          const duration = (await decodeVoice(audio)).duration;
          if (controller.signal.aborted) return;
          lines.push(...shiftLines(parseTimestampsToLines(chunk, marks, duration), offset));
          parts.push(new Uint8Array(await audio.arrayBuffer()));
          offset += duration;
          setVoice({ phase: "preparing", done: parts.length, total: chunks.length });
        }
        await fonts;
        const blob = new Blob([joinMp3(parts) as BlobPart], { type: "audio/mpeg" });
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setVoice({ phase: "ready", url, blob, duration: offset, lines });
      } catch (err) {
        if (controller.signal.aborted) return;
        setVoice({
          phase: "error",
          message: t(err instanceof VoiceError ? voiceErrorKey(err.code) : "video.failed"),
        });
      }
    })();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [chunks, language, attempt, t]);

  useEffect(() => {
    let alive = true;
    void videoExportMode()
      .then((found) => alive && setMode(found))
      .catch(() => alive && setMode(null));
    return () => {
      alive = false;
    };
  }, []);

  /* Foco no ✕ ao abrir e de volta ao botão que abriu; fechar cancela a exportação. */
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => {
      exportAbort.current?.abort();
      opener?.focus?.();
    };
  }, []);

  /* Pré-visualização: desenha no instante do áudio (cada imagem a tocar). */
  const lines = voice.phase === "ready" ? voice.lines : null;
  const draw = useCallback(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !lines) return;
    const audio = audioRef.current;
    /* Em repouso no início: a 1.ª linha já acesa (não a meio do fade-in). */
    const t = audio && (!audio.paused || audio.currentTime > 0) ? audio.currentTime : (lines[0]?.start ?? 0) + 0.3;
    renderLyricsFrame(ctx, PREVIEW_W, PREVIEW_H, t, lines, reference);
  }, [lines, reference]);

  useEffect(() => {
    if (voice.phase !== "ready") return;
    const audio = new Audio(voice.url);
    audio.preload = "auto";
    audioRef.current = audio;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      audio.currentTime = 0;
      draw();
    };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    draw();
    return () => {
      audio.pause();
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audioRef.current = null;
    };
  }, [voice, draw]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, draw]);

  function togglePreview() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      stopAnswerSpeech();
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }

  async function share(file: SavedMedia) {
    const type = mediaType(file.name);
    if (!canShareMedia(type)) {
      downloadInBrowser(file.blob, file.name);
      setMaking({ phase: "done", message: t("video.downloaded") });
      return;
    }
    const result = await shareMediaFile(file, title || "Biblos");
    if (result === "not-allowed") setMaking({ phase: "ready", file });
    else if (result === "failed") setMaking({ phase: "error", message: t("video.shareFailed") });
    else setMaking({ phase: "ready", file });
  }

  function startExport() {
    if (making.phase === "ready") return void share(making.file);
    if (voice.phase !== "ready" || !mode || making.phase === "working") return;
    audioRef.current?.pause();
    const controller = new AbortController();
    exportAbort.current = controller;
    const name = mediaFileName(title, videoExtension(mode));
    setMaking({ phase: "working", progress: 0 });
    /* Sem esperas antes daqui: o caminho por gravador precisa do toque. */
    exportLyricsVideo({
      mode,
      audioBlob: voice.blob,
      lines: voice.lines,
      referenceTitle: reference,
      fileName: name,
      signal: controller.signal,
      onProgress: (fraction) => {
        if (!controller.signal.aborted) setMaking({ phase: "working", progress: fraction });
      },
    })
      .then(async (file) => {
        if (controller.signal.aborted) return;
        const saved = await saveMediaFile(`video|${title}|${text.length}`, file, name, {
          download: false,
        });
        await share(saved);
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
        setMaking({ phase: "error", message: t("video.failed") });
      });
  }

  const working = making.phase === "working";
  const percent = working ? Math.round(making.progress * 100) : 0;
  const unsupported = mode === null;
  const ctaLabel = working ? t("video.making", { percent: String(percent) }) : t("video.share");
  const note =
    voice.phase === "error"
      ? voice.message
      : unsupported
        ? t("video.unsupported")
        : making.phase === "error" || making.phase === "done"
          ? making.message
          : null;

  return createPortal(
    <div className="lyrics-video" role="dialog" aria-modal="true" aria-labelledby="lyrics-video-title">
      <header className="lyrics-video-head">
        <button
          ref={closeRef}
          type="button"
          className="lyrics-video-close"
          aria-label={t("video.close")}
          onClick={onClose}
        >
          <YvIcon name="close" opsz={24} />
        </button>
        <h2 id="lyrics-video-title" className="lyrics-video-title">
          {t("video.title")}
        </h2>
      </header>

      <div className="lyrics-video-stage">
        <div className="lyrics-video-frame">
          <canvas
            ref={canvasRef}
            className="lyrics-video-canvas"
            width={PREVIEW_W}
            height={PREVIEW_H}
            aria-label={t("video.preview")}
            role="img"
          />
          {voice.phase === "preparing" ? (
            <p className="lyrics-video-status" role="status">
              <span className="ai-study-dictation-spinner" aria-hidden="true" />
              {voice.total > 1
                ? t("video.preparingParts", { done: String(voice.done), total: String(voice.total) })
                : t("video.preparing")}
            </p>
          ) : voice.phase === "error" ? (
            <div className="lyrics-video-status" role="alert">
              <button type="button" className="lyrics-video-retry" onClick={() => setAttempt((n) => n + 1)}>
                {t("video.retry")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="lyrics-video-play"
              aria-label={playing ? t("video.pause") : t("video.play")}
              onClick={togglePreview}
            >
              <YvIcon name={playing ? "pause" : "play_arrow"} filled opsz={24} />
            </button>
          )}
        </div>
      </div>

      <footer className="lyrics-video-foot">
        {note ? (
          <p className="lyrics-video-note" role={making.phase === "error" ? "alert" : undefined}>
            {note}
          </p>
        ) : null}
        <button
          type="button"
          className={`lyrics-video-cta${working ? " is-working" : ""}`}
          style={working ? { ["--progress" as string]: `${percent}%` } : undefined}
          disabled={voice.phase !== "ready" || mode === undefined || unsupported || working}
          aria-busy={working || undefined}
          onClick={startExport}
        >
          <span>{ctaLabel}</span>
        </button>
      </footer>
    </div>,
    document.body,
  );
}
