/**
 * Áudio de uma resposta da IA (rodapé da resposta), padrão mini-leitor de
 * podcast:
 * - parado: « Écouter » + ⤓ « Télécharger l’audio » (+ ⤴ « Partager »
 *   depois de descarregado);
 * - a tocar / em pausa / a preparar: ⏮ · ▶/⏸ · ⏭ (bloco anterior /
 *   seguinte; tocar num parágrafo do texto também salta para ele) · tempo (decorrido /
 *   total quando já se sabe) · ✕ parar; por baixo velocidade (« 1,25× »:
 *   tocar volta a 1× + barra 0,5×–2×) e ⤓ / ⤴. Sem volume na página: o
 *   volume é o do telemóvel.
 * Descarregar junta as partes da voz num só mp3 (as já ouvidas não se pedem
 * outra vez), com progresso « 2/5 »; só com a resposta completa. Partilhar
 * usa o ficheiro já descarregado (folha do sistema). 🎬 « Vidéo » abre o
 * vídeo-letra (Statut) da resposta completa.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";
import { voiceErrorKey, type VoiceLanguage } from "../domain/voiceText";
import { formatClock, mediaFileName } from "../domain/audioJoin";
import {
  RATE_MAX,
  RATE_MIN,
  RATE_STEP,
  rateLabel,
  selectedVoice,
} from "../domain/voicePrefs";
import { readVoicePrefs, useVoicePrefs } from "../data/voiceSettings";
import {
  canShareMedia,
  saveMediaFile,
  shareMediaFile,
  useSavedMedia,
} from "../data/mediaFiles";
import {
  answerAudioBlob,
  setSpeechRate,
  speechResumePoint,
  stepParagraph,
  stopAnswerSpeech,
  toggleAnswerSpeech,
  useAnswerSpeech,
  useSpeechClock,
} from "./answerSpeech";

/* WebCodecs + muxer só carregam quando se abre o vídeo. */
const LyricsVideoModal = lazy(() =>
  import("./lyricsVideo/LyricsVideoModal").then((m) => ({ default: m.LyricsVideoModal })),
);

type Props = {
  speechKey: string;
  text: string;
  language: VoiceLanguage;
  /** Resposta completa: pode-se descarregar. */
  complete: boolean;
  /** Título do ficheiro (a pergunta). */
  title: string;
  /** Referência bíblica da conversa (vídeo-letra). */
  reference?: string;
};

type DownloadState =
  | { phase: "idle" }
  | { phase: "working"; done: number; total: number }
  | { phase: "done"; place?: string }
  | { phase: "error"; message: "download" | "share" };

export function AnswerAudio({ speechKey, text, language, complete, title, reference }: Props) {
  const { t } = useUiLocale();
  const { phase, error } = useAnswerSpeech(speechKey);
  const active = phase === "playing" || phase === "paused" || phase === "loading";
  /* O mesmo texto com a mesma voz = o mesmo ficheiro. */
  const fileKey = `${speechKey}|${selectedVoice(readVoicePrefs())}|${text.length}`;
  const file = useSavedMedia(fileKey);
  const [download, setDownload] = useState<DownloadState>({ phase: "idle" });
  const [videoOpen, setVideoOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  async function startDownload() {
    if (download.phase === "working") {
      abortRef.current?.abort();
      setDownload({ phase: "idle" });
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setDownload({ phase: "working", done: 0, total: 1 });
    try {
      const blob = await answerAudioBlob(text, language, controller.signal, (done, total) => {
        if (!controller.signal.aborted) setDownload({ phase: "working", done, total });
      });
      if (controller.signal.aborted) return;
      const saved = await saveMediaFile(fileKey, blob, mediaFileName(title));
      setDownload({ phase: "done", ...(saved.location ? { place: saved.location } : {}) });
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
      setDownload({ phase: "error", message: "download" });
    }
  }

  async function share() {
    if (!file) return;
    const result = await shareMediaFile(file, title || "Biblos");
    if (result === "failed") setDownload({ phase: "error", message: "share" });
  }

  const working = download.phase === "working";
  const fileActions = complete ? (
    <>
      <button
        type="button"
        className={`ai-audio-icon${working ? " is-working" : ""}`}
        aria-label={
          working
            ? t("voice.downloading", { done: String(download.done), total: String(download.total) })
            : t("voice.download")
        }
        title={t("voice.download")}
        aria-busy={working || undefined}
        onClick={() => void startDownload()}
      >
        {working ? (
          <span className="ai-study-dictation-spinner" aria-hidden="true" />
        ) : (
          <YvIcon name="download" opsz={20} />
        )}
      </button>
      {file && canShareMedia() ? (
        <button
          type="button"
          className="ai-audio-icon"
          aria-label={t("voice.share")}
          title={t("voice.share")}
          onClick={() => void share()}
        >
          <YvIcon name="ios_share" opsz={20} />
        </button>
      ) : null}
      <button
        type="button"
        className="ai-audio-icon"
        aria-label={t("video.title")}
        title={t("video.open")}
        aria-haspopup="dialog"
        onClick={() => setVideoOpen(true)}
      >
        <YvIcon name="movie" opsz={20} />
      </button>
    </>
  ) : null;

  const video = videoOpen ? (
    <Suspense fallback={null}>
      <LyricsVideoModal
        text={text}
        language={language}
        title={title}
        reference={reference}
        onClose={() => setVideoOpen(false)}
      />
    </Suspense>
  ) : null;

  const status =
    download.phase === "working" ? (
      <p className="ai-study-muted ai-audio-status" role="status">
        {t("voice.downloading", { done: String(download.done), total: String(download.total) })}
      </p>
    ) : download.phase === "done" ? (
      <p className="ai-study-muted ai-audio-status" role="status">
        {download.place
          ? t("voice.downloadedIn", { place: download.place })
          : t("voice.downloaded")}
      </p>
    ) : download.phase === "error" ? (
      <p className="ai-study-muted ai-audio-status" role="alert">
        {t(download.message === "share" ? "voice.shareFailed" : "voice.downloadFailed")}
      </p>
    ) : null;

  const errorLine = error ? (
    <p className="ai-study-muted ai-study-listen-error" role="alert">
      {t(voiceErrorKey(error))}
    </p>
  ) : null;

  if (!active) {
    /* Parou por falha a meio: « Reprendre » continua no bloco que falhou. */
    const resume = error ? speechResumePoint(speechKey) != null : false;
    return (
      <>
        <div className="ai-audio-idle">
          <button
            type="button"
            className="ai-study-listen is-idle"
            onClick={() => toggleAnswerSpeech(speechKey, text, language)}
          >
            <YvIcon name={resume ? "play_arrow" : "volume_up"} opsz={20} />
            {t(resume ? "voice.resume" : "voice.listen")}
          </button>
          {fileActions}
        </div>
        {status}
        {errorLine}
        {video}
      </>
    );
  }

  return (
    <>
      <AnswerPlayer
        speechKey={speechKey}
        phase={phase}
        onToggle={() => toggleAnswerSpeech(speechKey, text, language)}
        fileActions={fileActions}
      />
      {status}
      {errorLine}
      {video}
    </>
  );
}

function AnswerPlayer({
  speechKey,
  phase,
  onToggle,
  fileActions,
}: {
  speechKey: string;
  phase: "playing" | "paused" | "loading";
  onToggle: () => void;
  fileActions: React.ReactNode;
}) {
  const { t } = useUiLocale();
  const { elapsed, total } = useSpeechClock(speechKey);
  const { rate } = useVoicePrefs();
  const loading = phase === "loading";
  const fill = ((rate - RATE_MIN) / (RATE_MAX - RATE_MIN)) * 100;
  const time = total == null ? formatClock(elapsed) : `${formatClock(elapsed)} / ${formatClock(total)}`;
  return (
    <div className="ai-audio-player" role="group" aria-label={t("voice.player")}>
      <div className="ai-audio-row">
        <button
          type="button"
          className="ai-audio-icon"
          aria-label={t("voice.prevBlock")}
          title={t("voice.prevBlock")}
          onClick={() => stepParagraph(speechKey, -1)}
        >
          <YvIcon name="skip_previous" opsz={20} />
        </button>
        <button
          type="button"
          className="ai-audio-main"
          aria-label={
            loading ? t("voice.loading") : phase === "playing" ? t("voice.pause") : t("voice.resume")
          }
          aria-busy={loading || undefined}
          onClick={onToggle}
        >
          {loading ? (
            <span className="ai-study-dictation-spinner" aria-hidden="true" />
          ) : (
            <YvIcon name={phase === "playing" ? "pause" : "play_arrow"} filled opsz={20} />
          )}
        </button>
        <button
          type="button"
          className="ai-audio-icon"
          aria-label={t("voice.nextBlock")}
          title={t("voice.nextBlock")}
          onClick={() => stepParagraph(speechKey, 1)}
        >
          <YvIcon name="skip_next" opsz={20} />
        </button>
        <span
          className="ai-audio-time"
          aria-label={
            total == null
              ? formatClock(elapsed)
              : t("voice.time", { elapsed: formatClock(elapsed), total: formatClock(total) })
          }
        >
          {time}
        </span>
        <button
          type="button"
          className="ai-audio-icon ai-audio-stop"
          aria-label={t("voice.stop")}
          title={t("voice.stop")}
          onClick={stopAnswerSpeech}
        >
          <YvIcon name="close" opsz={20} />
        </button>
      </div>
      <div className="ai-audio-row">
        <button
          type="button"
          className="ai-audio-rate"
          aria-label={t("voice.rateReset")}
          title={t("voice.rateReset")}
          disabled={rate === 1}
          onClick={() => setSpeechRate(1)}
        >
          {rateLabel(rate)}
        </button>
        <input
          type="range"
          className="ai-audio-speed"
          min={RATE_MIN}
          max={RATE_MAX}
          step={RATE_STEP}
          value={rate}
          aria-label={t("voice.rate")}
          aria-valuetext={rateLabel(rate)}
          style={{ "--ai-audio-fill": `${fill}%` } as React.CSSProperties}
          onChange={(event) => setSpeechRate(Number(event.currentTarget.value))}
        />
        {fileActions}
      </div>
    </div>
  );
}
