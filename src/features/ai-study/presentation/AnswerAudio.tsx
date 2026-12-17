/**
 * Áudio de uma resposta da IA (rodapé da resposta), padrão mini-leitor de
 * podcast:
 * - parado: « Écouter » + ⤓ « Télécharger l’audio » (+ ⤴ « Partager »
 *   depois de descarregado);
 * - a tocar / em pausa / a preparar: ⟲10 · ▶/⏸ · 10⟳ · tempo (decorrido /
 *   total quando já se sabe) · ✕ parar; por baixo volume (🔈 cortar / repor
 *   + barra) e ⤓ / ⤴.
 * Descarregar junta as partes da voz num só mp3 (as já ouvidas não se pedem
 * outra vez), com progresso « 2/5 »; só com a resposta completa. Partilhar
 * usa o ficheiro já descarregado (folha do sistema).
 */
import { useEffect, useRef, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";
import { voiceErrorKey, type VoiceLanguage } from "../domain/voiceText";
import { audioFileName, formatClock } from "../domain/audioJoin";
import { selectedVoice } from "../domain/voicePrefs";
import { readVoicePrefs } from "../data/voiceSettings";
import {
  canShareAudio,
  saveAudioFile,
  shareAudioFile,
  useSavedAudio,
} from "../data/audioFiles";
import {
  SEEK_STEP_S,
  answerAudioBlob,
  seekAnswerSpeech,
  setSpeechVolume,
  stopAnswerSpeech,
  toggleAnswerSpeech,
  useAnswerSpeech,
  useSpeechClock,
  useSpeechVolume,
} from "./answerSpeech";

type Props = {
  speechKey: string;
  text: string;
  language: VoiceLanguage;
  /** Resposta completa: pode-se descarregar. */
  complete: boolean;
  /** Título do ficheiro (a pergunta). */
  title: string;
};

type DownloadState =
  | { phase: "idle" }
  | { phase: "working"; done: number; total: number }
  | { phase: "done"; place?: string }
  | { phase: "error"; message: "download" | "share" };

/** Volume antes de cortar o som (repor volta a ele). */
let volumeBeforeMute = 1;

export function AnswerAudio({ speechKey, text, language, complete, title }: Props) {
  const { t } = useUiLocale();
  const { phase, error } = useAnswerSpeech(speechKey);
  const active = phase === "playing" || phase === "paused" || phase === "loading";
  /* O mesmo texto com a mesma voz = o mesmo ficheiro. */
  const fileKey = `${speechKey}|${selectedVoice(readVoicePrefs())}|${text.length}`;
  const file = useSavedAudio(fileKey);
  const [download, setDownload] = useState<DownloadState>({ phase: "idle" });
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
      const saved = await saveAudioFile(fileKey, blob, audioFileName(title));
      setDownload({ phase: "done", ...(saved.location ? { place: saved.location } : {}) });
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
      setDownload({ phase: "error", message: "download" });
    }
  }

  async function share() {
    if (!file) return;
    const result = await shareAudioFile(file, title || "Biblos");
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
      {file && canShareAudio() ? (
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
    </>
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
    return (
      <>
        <div className="ai-audio-idle">
          <button
            type="button"
            className="ai-study-listen is-idle"
            onClick={() => toggleAnswerSpeech(speechKey, text, language)}
          >
            <YvIcon name="volume_up" opsz={20} />
            {t("voice.listen")}
          </button>
          {fileActions}
        </div>
        {status}
        {errorLine}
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
  const volume = useSpeechVolume();
  const loading = phase === "loading";
  const muted = volume === 0;
  const time = total == null ? formatClock(elapsed) : `${formatClock(elapsed)} / ${formatClock(total)}`;
  return (
    <div className="ai-audio-player" role="group" aria-label={t("voice.player")}>
      <div className="ai-audio-row">
        <button
          type="button"
          className="ai-audio-icon ai-audio-seek"
          aria-label={t("voice.back10")}
          title={t("voice.back10")}
          disabled={loading}
          onClick={() => seekAnswerSpeech(speechKey, -SEEK_STEP_S)}
        >
          <YvIcon name="replay_10" opsz={20} />
          <span aria-hidden="true">{SEEK_STEP_S}</span>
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
          className="ai-audio-icon ai-audio-seek"
          aria-label={t("voice.forward10")}
          title={t("voice.forward10")}
          disabled={loading}
          onClick={() => seekAnswerSpeech(speechKey, SEEK_STEP_S)}
        >
          <span aria-hidden="true">{SEEK_STEP_S}</span>
          <YvIcon name="forward_10" opsz={20} />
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
          className="ai-audio-icon"
          aria-label={muted ? t("voice.unmute") : t("voice.mute")}
          title={muted ? t("voice.unmute") : t("voice.mute")}
          aria-pressed={muted}
          onClick={() => {
            if (muted) setSpeechVolume(volumeBeforeMute || 1);
            else {
              volumeBeforeMute = volume;
              setSpeechVolume(0);
            }
          }}
        >
          <YvIcon name={muted ? "volume_off" : volume < 0.5 ? "volume_down" : "volume_up"} opsz={20} />
        </button>
        <input
          type="range"
          className="ai-audio-volume"
          min={0}
          max={100}
          step={5}
          value={Math.round(volume * 100)}
          aria-label={t("voice.volume")}
          aria-valuetext={`${Math.round(volume * 100)} %`}
          style={{ "--ai-audio-fill": `${Math.round(volume * 100)}%` } as React.CSSProperties}
          onChange={(event) => setSpeechVolume(Number(event.currentTarget.value) / 100)}
        />
        {fileActions}
      </div>
    </div>
  );
}
