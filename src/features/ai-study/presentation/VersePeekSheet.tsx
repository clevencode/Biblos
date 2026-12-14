/**
 * Pré-visualização rápida de uma referência citada pela IA: folha inferior
 * por cima da conversa (sem sair dela) com o texto dos versículos na versão
 * da conversa, recolhido a 5 linhas, e « Ouvrir dans la Bible ». Fecha com
 * o véu, ✕, voltar do Android ou Esc; o foco volta ao link tocado.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";
import { useBackLayer } from "../../../hooks/useBackLayer";
import { loadUsfmVerses, type VerseLine } from "../../../bible/verseText";
import { bibleVersionTitle } from "../../../bible/bibleVersions";
import { ScriptureQuote } from "./ScriptureQuote";

export type PeekRef = { usfm: string; label: string };

type Props = {
  peek: PeekRef | null;
  versionId: string;
  onClose: () => void;
  onOpenInBible: (usfm: string) => void;
};

type Load =
  | { state: "loading" }
  | { state: "ready"; lines: VerseLine[] }
  | { state: "empty" };

export function VersePeekSheet({ peek, versionId, onClose, onOpenInBible }: Props) {
  const { t } = useUiLocale();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const open = Boolean(peek);

  useBackLayer(open, onClose);

  useEffect(() => {
    if (!peek) return;
    let alive = true;
    setLoad({ state: "loading" });
    void loadUsfmVerses(versionId, peek.usfm).then((lines) => {
      if (alive) setLoad(lines.length ? { state: "ready", lines } : { state: "empty" });
    });
    return () => {
      alive = false;
    };
  }, [peek, versionId]);

  /* Foco: entra no ✕ ao abrir; volta ao link da resposta ao fechar. */
  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => returnFocus.current?.focus({ preventScroll: true });
  }, [open]);

  if (!peek || typeof document === "undefined") return null;
  const text =
    load.state === "ready" ? load.lines.map((line) => line.text).join(" ") : "";

  return createPortal(
    <div className="ai-peek-layer">
      <div className="ai-peek-scrim" aria-hidden="true" onClick={onClose} />
      <section
        className="ai-peek"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-peek-title"
      >
        <header className="ai-peek-head">
          <h2 id="ai-peek-title" className="ai-peek-title">
            {peek.label}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="ai-drawer-icon-btn"
            aria-label={t("common.close")}
            title={t("common.close")}
            onClick={onClose}
          >
            <YvIcon name="close" />
          </button>
        </header>
        {load.state === "loading" ? (
          <div className="ai-study-skeleton ai-peek-loading" aria-hidden="true">
            <span className="ai-study-skel" />
            <span className="ai-study-skel" />
            <span className="ai-study-skel is-short" />
          </div>
        ) : load.state === "ready" ? (
          <ScriptureQuote text={text}>
            {load.lines.map((line) => (
              <span key={line.number}>
                <sup className="ai-peek-verse">{line.number}</sup>
                {line.text}{" "}
              </span>
            ))}
          </ScriptureQuote>
        ) : (
          <p className="ai-study-muted">{t("study.ai.peekEmpty")}</p>
        )}
        <footer className="ai-peek-foot">
          <span className="ai-peek-version">{bibleVersionTitle(versionId)}</span>
          <button
            type="button"
            className="ai-study-retry ai-peek-open"
            onClick={() => {
              onClose();
              onOpenInBible(peek.usfm);
            }}
          >
            <YvIcon name="menu_book" opsz={20} />
            {t("study.ai.peekOpen")}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
