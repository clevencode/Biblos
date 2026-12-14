/**
 * Sessão de revisão (padrão Anki / apps de memorização bíblica): a frente
 * mostra a referência e pede para recitar; « Indice » mostra a primeira
 * letra de cada palavra; « Afficher le verset » vira o cartão; quatro notas
 * com o próximo intervalo em cada botão. Teclado: Espaço/Enter vira, H dica,
 * 1–4 notas. A resposta só entra no DOM depois de virar (leitor de ecrã não a
 * anuncia antes). Um cartão que volta em menos de 20 min fica na sessão.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import { getFlashcard, saveFlashcardReview } from "../data/flashcardStore";
import { loadFlashcardText } from "../data/flashcardText";
import type { Flashcard } from "../domain/flashcard";
import { firstLetters } from "../domain/hints";
import {
  formatInterval,
  GRADES,
  gradeSrs,
  previewSrs,
  Rating,
  staysInSession,
  type Grade,
} from "../domain/scheduler";
import { cardTitle, versionAbbr, useIntervalUnits } from "./cardLabels";

const GRADE_COPY: Record<Grade, UiCopyKey> = {
  [Rating.Again]: "cards.grade.again",
  [Rating.Hard]: "cards.grade.hard",
  [Rating.Good]: "cards.grade.good",
  [Rating.Easy]: "cards.grade.easy",
};

const GRADE_CLASS: Record<Grade, string> = {
  [Rating.Again]: "is-again",
  [Rating.Hard]: "is-hard",
  [Rating.Good]: "is-good",
  [Rating.Easy]: "is-easy",
};

type Props = {
  /** Fila inicial (ids), já ordenada por `reviewQueue`. */
  queue: readonly string[];
  onFinish: () => void;
};

export function FlashcardReview({ queue: initialQueue, onFinish }: Props) {
  const { t } = useUiLocale();
  const units = useIntervalUnits();
  const [queue, setQueue] = useState<string[]>(() => [...initialQueue]);
  const [done, setDone] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [hint, setHint] = useState(false);
  const [text, setText] = useState<{ id: string; value: string } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const card: Flashcard | null = queue[0] ? getFlashcard(queue[0]) : null;
  /* Cartão apagado noutro aparelho a meio da sessão: salta-o. */
  useEffect(() => {
    if (queue[0] && !card) setQueue((q) => q.slice(1));
  }, [queue, card]);

  useEffect(() => {
    if (!card) return;
    let alive = true;
    void loadFlashcardText(card).then((value) => {
      if (alive) setText({ id: card.id, value });
    });
    return () => {
      alive = false;
    };
  }, [card?.id]);

  /* Novo cartão: frente, sem dica, foco no cartão. */
  useEffect(() => {
    setRevealed(false);
    setHint(false);
    cardRef.current?.focus({ preventScroll: true });
  }, [queue[0], done]);

  const verseText = text && card && text.id === card.id ? text.value : null;
  const now = Date.now();
  const preview = useMemo(
    () => (card && revealed ? previewSrs(card.srs, new Date(now)) : null),
    [card?.id, card?.srs, revealed],
  );

  const grade = useCallback(
    (value: Grade) => {
      if (!card || !revealed) return;
      const at = new Date();
      const next = gradeSrs(card.srs, value, at);
      saveFlashcardReview(card.id, next, at);
      setDone((n) => n + 1);
      setQueue((q) => {
        const rest = q.slice(1);
        return staysInSession(next, at) ? [...rest, card.id] : rest;
      });
    },
    [card, revealed],
  );

  /* Teclado: Espaço/Enter vira, H dica, 1–4 notas. */
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea")) return;
      if (!revealed && (event.key === " " || event.key === "Enter")) {
        if (target?.closest("button")) return;
        event.preventDefault();
        setRevealed(true);
      } else if (!revealed && event.key.toLowerCase() === "h") {
        setHint(true);
      } else if (revealed && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        grade(GRADES[Number(event.key) - 1]!);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, grade]);

  if (!card) {
    return (
      <div className="cards-review is-done">
        <YvIcon name="check_circle" filled className="cards-done-icon" />
        <h2 className="cards-done-title">{t("cards.done")}</h2>
        <p className="cards-muted">{t("cards.doneSummary", { count: done })}</p>
        <button type="button" className="cards-primary" onClick={onFinish}>
          {t("cards.backToDeck")}
        </button>
      </div>
    );
  }

  const total = done + queue.length;
  const lang = card.versionId === "ht98" ? "ht" : "fr";

  return (
    <div className="cards-review">
      <div
        className="cards-progress"
        role="progressbar"
        aria-label={t("cards.progress", { n: done + 1, total })}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <span style={{ width: `${(done / Math.max(1, total)) * 100}%` }} />
      </div>
      <p className="cards-muted cards-progress-label" aria-hidden="true">
        {t("cards.progress", { n: done + 1, total })}
      </p>

      <div
        ref={cardRef}
        tabIndex={-1}
        className={`cards-card${revealed ? " is-revealed" : ""}`}
        aria-live="polite"
      >
        <p className="cards-card-ref">
          {cardTitle(card)}
          <span className="cards-version">{versionAbbr(card.versionId)}</span>
        </p>
        {revealed ? (
          <p className="cards-card-text" lang={lang}>
            {verseText === null ? "…" : verseText || t("cards.textUnavailable")}
          </p>
        ) : hint && verseText ? (
          <p className="cards-card-hint" lang={lang}>
            {firstLetters(verseText)}
          </p>
        ) : (
          <p className="cards-muted">{t("cards.recite")}</p>
        )}
      </div>

      {revealed && preview ? (
        <div className="cards-grades" role="group" aria-label={t("cards.gradeQuestion")}>
          {GRADES.map((value, i) => {
            const when = formatInterval(now, Date.parse(preview[value].due), units);
            return (
              <button
                key={value}
                type="button"
                className={`cards-grade ${GRADE_CLASS[value]}`}
                aria-keyshortcuts={String(i + 1)}
                aria-label={`${t(GRADE_COPY[value])} · ${when}`}
                onClick={() => grade(value)}
              >
                <span className="cards-grade-when">{when}</span>
                <span className="cards-grade-label">{t(GRADE_COPY[value])}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="cards-actions">
          <button
            type="button"
            className="cards-secondary"
            disabled={hint || !verseText}
            aria-keyshortcuts="H"
            onClick={() => setHint(true)}
          >
            <YvIcon name="hint" />
            {t("cards.hint")}
          </button>
          <button
            type="button"
            className="cards-primary"
            aria-keyshortcuts="Space"
            onClick={() => setRevealed(true)}
          >
            <YvIcon name="visibility" />
            {t("cards.show")}
          </button>
        </div>
      )}
    </div>
  );
}
