/**
 * Citação das Escrituras dentro de uma resposta da IA: bloco à parte (borda
 * lateral, fundo subtil, fonte do texto bíblico) para separar a Palavra da
 * explicação. Mais de 5 linhas: mostra a prévia e « Voir le passage complet ».
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";

type Props = {
  children: ReactNode;
  /** Texto (muda no streaming → volta a medir). */
  text: string;
  /** Índice do parágrafo na resposta (destaque da leitura em voz alta). */
  speechIndex?: number;
  /** Leitura ativa: o bloco é um ponto de salto do áudio (foco + dica). */
  seekable?: { tabIndex: number; title: string };
};

export function ScriptureQuote({ children, text, speechIndex, seekable }: Props) {
  const { t } = useUiLocale();
  const ref = useRef<HTMLQuoteElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  /* Com o corte (line-clamp 5) ativo, o texto cabe? Medido antes da pintura. */
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    setOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [text, expanded]);

  return (
    <figure className="ai-study-scripture" data-speech={speechIndex} {...seekable}>
      <blockquote
        ref={ref}
        className={`ai-study-scripture-text${expanded ? "" : " is-clamped"}`}
      >
        {children}
      </blockquote>
      {overflows || expanded ? (
        <button
          type="button"
          className="ai-study-scripture-more"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {t(expanded ? "study.ai.quoteLess" : "study.ai.quoteMore")}
        </button>
      ) : null}
    </figure>
  );
}
