/**
 * Secção « Cartes » (menu da app): o baralho de memorização. Resumo
 * (« N à revoir · M cartes ») com o botão « Réviser », lista em dois grupos
 * (À revoir / Plus tard) com o estado de cada cartão e menu « ⋯ » (abrir na
 * Bíblia, recomeçar, retirar). « Réviser » abre a sessão (FlashcardReview).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { YvIcon } from "../../../components/YvIcon";
import { useDismissOnOutsidePress } from "../../../hooks/useDismissOnOutsidePress";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { deleteFlashcard, resetFlashcard } from "../data/flashcardStore";
import { loadFlashcardText } from "../data/flashcardText";
import { flashcardOpenUsfm, type Flashcard } from "../domain/flashcard";
import {
  deckCounts,
  formatInterval,
  isNew,
  reviewQueue,
} from "../domain/scheduler";
import { cardTitle, useIntervalUnits, versionAbbr } from "./cardLabels";
import { FlashcardReview } from "./FlashcardReview";
import { useFlashcardList } from "./useFlashcards";

type Props = {
  active: boolean;
  onOpenRef: (usfm: string, versionId: string) => void;
  onExit: () => void;
};

/** Início do texto do cartão (carregado quando a linha aparece). */
function CardSnippet({ card }: { card: Flashcard }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let alive = true;
    void loadFlashcardText(card).then((value) => {
      if (alive) setText(value);
    });
    return () => {
      alive = false;
    };
  }, [card.id]);
  return text ? (
    <span className="cards-row-snippet" lang={card.versionId === "ht98" ? "ht" : "fr"}>
      {text}
    </span>
  ) : null;
}

export function FlashcardsScreen({ active, onOpenRef, onExit }: Props) {
  const { t } = useUiLocale();
  const units = useIntervalUnits();
  const cards = useFlashcardList();
  const [session, setSession] = useState<string[] | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuFor(null), []);
  useDismissOnOutsidePress(menuFor !== null, menuRef, closeMenu);

  /* Fechar a secção termina a sessão (o que já foi revisto está gravado). */
  useEffect(() => {
    if (!active) {
      setSession(null);
      setMenuFor(null);
    }
  }, [active]);

  const now = Date.now();
  const { queue, counts, later, nextDue } = useMemo(() => {
    const at = new Date();
    const queue = reviewQueue(cards, at);
    const inQueue = new Set(queue.map((c) => c.id));
    const later = cards
      .filter((c) => !inQueue.has(c.id))
      .sort((a, b) => a.srs.due.localeCompare(b.srs.due));
    return {
      queue,
      counts: deckCounts(cards, at),
      later,
      nextDue: later[0] ? Date.parse(later[0].srs.due) : null,
    };
  }, [cards, session]);

  function status(card: Flashcard): string {
    if (isNew(card.srs)) return t("cards.status.new");
    const due = Date.parse(card.srs.due);
    if (due <= now) return t("cards.status.due");
    return t("cards.status.in", { when: formatInterval(now, due, units) });
  }

  function remove(card: Flashcard) {
    setMenuFor(null);
    if (!window.confirm(t("cards.removeConfirm", { ref: cardTitle(card) }))) return;
    deleteFlashcard(card.id);
  }

  function renderRow(card: Flashcard) {
    const menuOpen = menuFor === card.id;
    const title = cardTitle(card);
    return (
      <li key={card.id} className="cards-row">
        <button
          type="button"
          className="cards-row-main"
          onClick={() => onOpenRef(flashcardOpenUsfm(card), card.versionId)}
          aria-label={`${title} · ${t("cards.open")}`}
        >
          <span className="cards-row-head">
            <span className="cards-row-ref">
              {title}
              <span className="cards-version">{versionAbbr(card.versionId)}</span>
            </span>
            <span className="cards-row-status">{status(card)}</span>
          </span>
          <CardSnippet card={card} />
        </button>
        <button
          type="button"
          className="cards-icon-btn"
          aria-label={t("cards.more", { ref: title })}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuFor(menuOpen ? null : card.id)}
        >
          <YvIcon name="more_horiz" opsz={20} />
        </button>
        {menuOpen ? (
          <div ref={menuRef} className="cards-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              className="cards-menu-item"
              onClick={() => {
                setMenuFor(null);
                onOpenRef(flashcardOpenUsfm(card), card.versionId);
              }}
            >
              <YvIcon name="menu_book" opsz={20} />
              {t("cards.open")}
            </button>
            {!isNew(card.srs) ? (
              <button
                type="button"
                role="menuitem"
                className="cards-menu-item"
                onClick={() => {
                  setMenuFor(null);
                  resetFlashcard(card.id);
                }}
              >
                <YvIcon name="history" opsz={20} />
                {t("cards.reset")}
              </button>
            ) : null}
            <button
              type="button"
              role="menuitem"
              className="cards-menu-item is-danger"
              onClick={() => remove(card)}
            >
              <YvIcon name="delete" opsz={20} />
              {t("cards.delete")}
            </button>
          </div>
        ) : null}
      </li>
    );
  }

  return (
    <div className="cards-screen">
      <header className="cards-top">
        {session ? (
          <button
            type="button"
            className="cards-icon-btn"
            aria-label={t("cards.endSession")}
            title={t("cards.endSession")}
            onClick={() => setSession(null)}
          >
            <YvIcon name="chevron_left" />
          </button>
        ) : null}
        <h1 className="cards-top-title">{t("cards.title")}</h1>
        <button
          type="button"
          className="cards-icon-btn"
          aria-label={t("common.close")}
          title={t("common.close")}
          onClick={onExit}
        >
          <YvIcon name="close" />
        </button>
      </header>

      <div className="cards-body">
        {session ? (
          <FlashcardReview queue={session} onFinish={() => setSession(null)} />
        ) : cards.length ? (
          <>
            <section className="cards-hero">
              <p className="cards-hero-summary">
                {t("cards.summary", { due: counts.due, total: counts.total })}
              </p>
              {queue.length ? (
                <button
                  type="button"
                  className="cards-primary"
                  onClick={() => setSession(queue.map((c) => c.id))}
                >
                  <YvIcon name="cards" filled />
                  {t("cards.reviewCount", { count: queue.length })}
                </button>
              ) : nextDue ? (
                <p className="cards-muted">
                  {t("cards.nothingDue", {
                    when: formatInterval(now, nextDue, units),
                  })}
                </p>
              ) : null}
            </section>
            {queue.length ? (
              <section className="cards-group">
                <h2 className="cards-group-title">{t("cards.group.due")}</h2>
                <ul>{queue.map(renderRow)}</ul>
              </section>
            ) : null}
            {later.length ? (
              <section className="cards-group">
                <h2 className="cards-group-title">{t("cards.group.later")}</h2>
                <ul>{later.map(renderRow)}</ul>
              </section>
            ) : null}
          </>
        ) : (
          <div className="cards-empty">
            <YvIcon name="cards" className="cards-empty-icon" />
            <p className="cards-muted">{t("cards.empty")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
