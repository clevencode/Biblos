/**
 * Painel « Voix » da gaveta da IA (segundo ecrã, como « Données et
 * mémoire »): leitura automática das respostas (ligar / desligar) e escolha
 * da voz — tocar numa voz escolhe-a e toca um exemplo.
 * Guardado no aparelho (`data/voiceSettings`).
 */
import { useEffect, useMemo, useState, type RefObject } from "react";
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { listVoices } from "../data/voiceService";
import { setVoicePrefs, useVoicePrefs } from "../data/voiceSettings";
import {
  DEFAULT_VOICE,
  selectedVoice,
  voiceOptions,
  type VoiceOption,
} from "../domain/voicePrefs";
import {
  voiceErrorKey,
  voiceLanguage,
  type VoiceLanguage,
} from "../domain/voiceText";
import {
  stopAnswerSpeech,
  toggleAnswerSpeech,
  useAnswerSpeech,
} from "./answerSpeech";

type Props = {
  backRef: RefObject<HTMLButtonElement | null>;
  onBack: () => void;
};

export function AiVoiceSettings({ backRef, onBack }: Props) {
  const { t, locale } = useUiLocale();
  const prefs = useVoicePrefs();
  const chosen = selectedVoice(prefs);
  const language = voiceLanguage(locale);
  const [live, setLive] = useState<VoiceOption[] | null>(null);

  /* Vozes do servidor (senão, a reserva); sair do painel cala o exemplo. */
  useEffect(() => {
    let gone = false;
    void listVoices().then((voices) => {
      if (!gone) setLive(voices);
    });
    return () => {
      gone = true;
      stopAnswerSpeech();
    };
  }, []);

  const options = useMemo(() => voiceOptions(live, chosen), [live, chosen]);

  return (
    <div className="ai-drawer-wrap">
      <div className="ai-drawer is-sub">
        <header className="ai-drawer-head is-sub">
          <button
            ref={backRef}
            type="button"
            className="ai-drawer-icon-btn"
            aria-label={t("common.back")}
            title={t("common.back")}
            onClick={onBack}
          >
            <YvIcon name="chevron_left" opsz={24} />
          </button>
          <h2 className="ai-drawer-title is-sub">{t("voice.settings")}</h2>
        </header>
        <div className="ai-drawer-list">
          <section className="ai-drawer-section">
            <ul>
              <li>
                <button
                  type="button"
                  className="ai-drawer-row"
                  role="switch"
                  aria-checked={prefs.autoplay}
                  onClick={() => setVoicePrefs({ autoplay: !prefs.autoplay })}
                >
                  <YvIcon
                    name="volume_up"
                    opsz={20}
                    className="ai-drawer-row-icon"
                  />
                  <span className="ai-drawer-row-label is-wrap">
                    {t("voice.autoplay")}
                    <span className="ai-drawer-hint">
                      {t("voice.autoplayHint")}
                    </span>
                  </span>
                  <span
                    className={`ai-drawer-switch${prefs.autoplay ? " is-on" : ""}`}
                    aria-hidden="true"
                  />
                </button>
              </li>
            </ul>
          </section>
          <section className="ai-drawer-section">
            <h3 className="ai-drawer-label">{t("voice.choose")}</h3>
            <p className="ai-drawer-hint ai-voice-note">
              {t("voice.accentNote")}
            </p>
            <ul role="radiogroup" aria-label={t("voice.choose")}>
              {options.map((option) => (
                <VoiceRow
                  key={option.id}
                  option={option}
                  selected={option.id === chosen}
                  language={language}
                />
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

/**
 * Uma voz: tocar escolhe-a E toca logo o exemplo (como os seletores de voz
 * do sistema); tocar de novo enquanto toca, pára. À direita, o estado do
 * exemplo: a preparar (rodinha), a tocar (barras animadas), erro (na linha).
 */
function VoiceRow({
  option,
  selected,
  language,
}: {
  option: VoiceOption;
  selected: boolean;
  language: VoiceLanguage;
}) {
  const { t } = useUiLocale();
  const previewKey = `preview:${option.id}`;
  const { phase, error } = useAnswerSpeech(previewKey);
  const active = phase === "playing" || phase === "loading";
  const status =
    phase === "loading"
      ? t("voice.loading")
      : phase === "playing"
        ? t("voice.previewPlaying")
        : phase === "error" && error
          ? t(voiceErrorKey(error))
          : null;

  function choose() {
    if (active) {
      stopAnswerSpeech();
      return;
    }
    /* A por omissão volta a « sem escolha » (segue o servidor). */
    setVoicePrefs({ voice: option.id === DEFAULT_VOICE ? null : option.id });
    void toggleAnswerSpeech(
      previewKey,
      t("voice.sample", { name: option.name }),
      language,
      option.id,
    );
  }

  return (
    <li>
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        className={`ai-drawer-row ai-voice-row${selected ? " is-on" : ""}${
          active ? " is-previewing" : ""
        }`}
        onClick={choose}
      >
        <span
          className={`ai-voice-radio${selected ? " is-on" : ""}`}
          aria-hidden="true"
        />
        <span className="ai-drawer-row-label is-wrap">
          {option.name}
          {status || option.id === DEFAULT_VOICE ? (
            <span
              className={`ai-drawer-hint${phase === "error" ? " ai-voice-error" : ""}`}
              aria-live="polite"
            >
              {status ?? t("voice.default")}
            </span>
          ) : null}
        </span>
        <span className="ai-voice-state" aria-hidden="true">
          {phase === "loading" ? (
            <span className="ai-study-dictation-spinner" />
          ) : phase === "playing" ? (
            <span className="ai-voice-bars">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <YvIcon name="volume_up" opsz={20} />
          )}
        </span>
      </button>
    </li>
  );
}
