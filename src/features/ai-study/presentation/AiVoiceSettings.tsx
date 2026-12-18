/**
 * Painel « Voix » da gaveta da IA (segundo ecrã, como « Données et
 * mémoire »): leitura automática, normalização e « jouer avec les autres
 * sons » (ligar / desligar), efeito
 * de voz (até 3 predefinidos) e escolha da voz — tocar num efeito ou numa
 * voz escolhe-o e toca um exemplo.
 * Guardado no aparelho (`data/voiceSettings`).
 */
import { useEffect, type RefObject } from "react";
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { setVoicePrefs, useVoicePrefs } from "../data/voiceSettings";
import {
  DEFAULT_VOICE,
  VOICE_IDS,
  selectedVoice,
  voiceName,
  type VoiceId,
} from "../domain/voicePrefs";
import { VOICE_EFFECT_IDS } from "../domain/voiceEffects";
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

  /* Sair do painel cala o exemplo. */
  useEffect(() => stopAnswerSpeech, []);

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
              <li>
                <button
                  type="button"
                  className="ai-drawer-row"
                  role="switch"
                  aria-checked={prefs.normalize}
                  onClick={() => setVoicePrefs({ normalize: !prefs.normalize })}
                >
                  <YvIcon
                    name="volume_down"
                    opsz={20}
                    className="ai-drawer-row-icon"
                  />
                  <span className="ai-drawer-row-label is-wrap">
                    {t("voice.normalize")}
                    <span className="ai-drawer-hint">
                      {t("voice.normalizeHint")}
                    </span>
                  </span>
                  <span
                    className={`ai-drawer-switch${prefs.normalize ? " is-on" : ""}`}
                    aria-hidden="true"
                  />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="ai-drawer-row"
                  role="switch"
                  aria-checked={prefs.mix}
                  onClick={() => setVoicePrefs({ mix: !prefs.mix })}
                >
                  <YvIcon
                    name="volume_up"
                    opsz={20}
                    className="ai-drawer-row-icon"
                  />
                  <span className="ai-drawer-row-label is-wrap">
                    {t("voice.mix")}
                    <span className="ai-drawer-hint">{t("voice.mixHint")}</span>
                  </span>
                  <span
                    className={`ai-drawer-switch${prefs.mix ? " is-on" : ""}`}
                    aria-hidden="true"
                  />
                </button>
              </li>
            </ul>
          </section>
          <section className="ai-drawer-section">
            <h3 className="ai-drawer-label">{t("voice.effect")}</h3>
            <p className="ai-drawer-hint ai-voice-note">{t("voice.effectNote")}</p>
            <ul role="radiogroup" aria-label={t("voice.effect")}>
              {([null, ...VOICE_EFFECT_IDS] as const).map((id) => (
                <PreviewRow
                  key={id ?? "none"}
                  label={t(id ? `voice.effect.${id}` : "voice.effect.none")}
                  hint={t(id ? `voice.effect.${id}.hint` : "voice.effect.none.hint")}
                  selected={prefs.effect === id}
                  previewKey={`effect:${id ?? "none"}`}
                  sample={t("voice.effectSample")}
                  language={language}
                  voice={chosen}
                  onChoose={() => setVoicePrefs({ effect: id })}
                />
              ))}
            </ul>
          </section>
          <section className="ai-drawer-section">
            <h3 className="ai-drawer-label">{t("voice.choose")}</h3>
            <p className="ai-drawer-hint ai-voice-note">
              {t("voice.accentNote")}
            </p>
            <ul role="radiogroup" aria-label={t("voice.choose")}>
              {VOICE_IDS.map((id) => (
                <PreviewRow
                  key={id}
                  label={voiceName(id)}
                  hint={id === DEFAULT_VOICE ? t("voice.default") : undefined}
                  selected={id === chosen}
                  previewKey={`preview:${id}`}
                  sample={t("voice.sample", { name: voiceName(id) })}
                  language={language}
                  voice={id}
                  /* A por omissão volta a « sem escolha » (segue o servidor). */
                  onChoose={() => setVoicePrefs({ voice: id === DEFAULT_VOICE ? null : id })}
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
 * Uma opção com exemplo (voz ou efeito): tocar escolhe-a E toca logo o
 * exemplo (como os seletores de voz do sistema); tocar de novo enquanto
 * toca, pára. À direita, o estado do exemplo: a preparar (rodinha), a tocar
 * (barras animadas), erro (na linha).
 */
function PreviewRow({
  label,
  hint,
  selected,
  previewKey,
  sample,
  language,
  voice,
  onChoose,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  previewKey: string;
  sample: string;
  language: VoiceLanguage;
  voice: VoiceId;
  onChoose: () => void;
}) {
  const { t } = useUiLocale();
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
    onChoose();
    toggleAnswerSpeech(previewKey, sample, language, voice);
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
          {label}
          {status || hint ? (
            <span
              className={`ai-drawer-hint${phase === "error" ? " ai-voice-error" : ""}`}
              aria-live="polite"
            >
              {status ?? hint}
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
