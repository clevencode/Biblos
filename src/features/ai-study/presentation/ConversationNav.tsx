/**
 * Navegação de conversas longas (padrão « conversation map / minimap » das
 * apps de chat — ChatGPT, Google AI Studio, Sourcegraph): na margem direita,
 * uma barra com um traço por pergunta (largura ∝ tamanho da resposta); o
 * traço da pergunta à vista fica destacado enquanto se rola (scroll-spy).
 * Tocar na barra (ou no balão do fast scroller) abre o painel « Sommaire »
 * com as perguntas (a atual marcada); escolher uma salta para ela. Fecha
 * com toque fora, voltar do Android ou Esc. Só com 2+ perguntas. Enquanto
 * a alça do fast scroller está à vista, a barra cede-lhe a margem.
 */
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react";
import { SPY_LINE } from "../domain/fastScroll";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { useBackLayer } from "../../../hooks/useBackLayer";
import { useDismissOnOutsidePress } from "../../../hooks/useDismissOnOutsidePress";
import { exchangeAnchor, type OutlineEntry } from "./StudyThread";

/** Largura do traço (px): 10–22, logarítmica no tamanho da resposta. */
export function barWidth(size: number): number {
  return Math.round(10 + Math.min(12, Math.log2(1 + size / 80) * 2.4));
}

/**
 * Scroll-spy: id da troca à vista no `scroller` (última cujo topo passou a
 * linha de leitura; no fim da conversa, a última).
 */
export function useActiveExchange(
  scroller: RefObject<HTMLElement | null>,
  entries: readonly OutlineEntry[],
  anchors: string,
): number | null {
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !entries.length) {
      setActive(null);
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      const line = box.top + box.height * SPY_LINE;
      let current = entries[0]!.exchangeId;
      const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 4;
      if (atEnd) current = entries[entries.length - 1]!.exchangeId;
      else {
        for (const entry of entries) {
          const node = document.getElementById(
            exchangeAnchor(anchors, entry.exchangeId),
          );
          if (node && node.getBoundingClientRect().top <= line)
            current = entry.exchangeId;
        }
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [scroller, entries, anchors]);
  return active;
}

type Props = {
  entries: readonly OutlineEntry[];
  active: number | null;
  /** Escolha no painel → salta para a pergunta. */
  onJump: (exchangeId: number) => void;
  /** Ecrã visível (fecha o painel ao sair). */
  visible: boolean;
  /** Painel aberto (controlado: o balão do fast scroller também o abre). */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A alça do fast scroller está à vista: a barra esconde-se. */
  yielding: boolean;
};

export function ConversationNav({
  entries,
  active,
  onJump,
  visible,
  open,
  onOpenChange,
  yielding,
}: Props) {
  const { t } = useUiLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  useBackLayer(visible && open, close);
  useDismissOnOutsidePress(open, rootRef, close);

  useEffect(() => {
    if (!visible || entries.length < 2) onOpenChange(false);
  }, [visible, entries.length, onOpenChange]);

  /* Abrir: a pergunta atual fica à vista no painel e recebe o foco. */
  useEffect(() => {
    if (!open) return;
    const current =
      panelRef.current?.querySelector<HTMLElement>('[aria-current="true"]') ??
      panelRef.current?.querySelector<HTMLElement>("button");
    current?.scrollIntoView({ block: "nearest" });
    current?.focus({ preventScroll: true });
  }, [open]);

  if (entries.length < 2) return null;

  return (
    <div
      ref={rootRef}
      className={`ai-conv-nav${yielding && !open ? " is-yielding" : ""}`}
    >
      <button
        ref={railRef}
        type="button"
        className="ai-conv-rail"
        aria-label={t("aiChat.outline")}
        title={t("aiChat.outline")}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onOpenChange(!open)}
      >
        {entries.map((entry) => (
          <span
            key={entry.exchangeId}
            className={`ai-conv-bar${entry.exchangeId === active ? " is-active" : ""}`}
            style={{ width: barWidth(entry.size) }}
          />
        ))}
      </button>
      {open ? (
        <nav
          ref={panelRef}
          id={panelId}
          className="ai-conv-panel"
          aria-label={t("aiChat.outline")}
        >
          <p className="ai-conv-label">{t("aiChat.outline")}</p>
          <ol>
            {entries.map((entry, index) => {
              const current = entry.exchangeId === active;
              return (
                <li key={entry.exchangeId}>
                  <button
                    type="button"
                    className={`ai-conv-item${current ? " is-active" : ""}`}
                    aria-current={current ? "true" : undefined}
                    onClick={() => {
                      onOpenChange(false);
                      onJump(entry.exchangeId);
                      railRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    <span className="ai-conv-index" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span className="ai-conv-text">{entry.question}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
    </div>
  );
}
