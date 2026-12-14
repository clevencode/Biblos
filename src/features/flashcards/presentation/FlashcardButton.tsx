/**
 * Botão reutilizável « Carte » (criar / retirar o cartão de memorização da
 * seleção), no padrão dos botões de guardar: ícone cheio = já no baralho,
 * `aria-pressed`, aviso curto que se anuncia ao leitor de ecrã. Retirar um
 * cartão já revisto pede confirmação (perde-se a progressão).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { useVerseFlashcard } from "./useFlashcards";

type Props = {
  flashcard: ReturnType<typeof useVerseFlashcard>;
  /** Referência legível da seleção (« Jean 3.16-18 »), para o aviso. */
  reference: string;
  className?: string;
  iconClassName?: string;
};

const NOTICE_MS = 2400;

export function FlashcardButton({
  flashcard,
  reference,
  className = "",
  iconClassName,
}: Props) {
  const { t } = useUiLocale();
  const [notice, setNotice] = useState<{ text: string; seq: number } | null>(
    null,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const exists = Boolean(flashcard.card);
  const label = exists ? t("cards.remove") : t("cards.create");

  useEffect(() => () => clearTimeout(timer.current), []);

  function announce(text: string) {
    clearTimeout(timer.current);
    setNotice((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 }));
    timer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }

  function toggle() {
    if (!flashcard.id) return;
    if (flashcard.card) {
      if (
        flashcard.card.srs.reps > 0 &&
        !window.confirm(t("cards.removeConfirm", { ref: reference }))
      ) {
        return;
      }
      flashcard.remove();
      announce(t("cards.removed", { ref: reference }));
      return;
    }
    if (flashcard.create()) announce(t("cards.created", { ref: reference }));
  }

  return (
    <>
      <button
        type="button"
        className={`${className}${exists ? " is-on" : ""}`}
        aria-pressed={exists}
        aria-label={label}
        title={label}
        disabled={!flashcard.id}
        onClick={toggle}
      >
        <YvIcon
          key={exists ? "on" : "off"}
          name="cards"
          filled={exists}
          className={`${iconClassName ?? ""} flashcard-toggle-icon`}
        />
      </button>
      {typeof document !== "undefined"
        ? createPortal(
            <div className="flashcard-notice-region" role="status" aria-live="polite">
              {notice ? (
                <p key={notice.seq} className="flashcard-notice">
                  <YvIcon name="cards" filled className="flashcard-notice-icon" />
                  <span>{notice.text}</span>
                </p>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
