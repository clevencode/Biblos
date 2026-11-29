type ChapterHeaderProps = {
  /** Título principal — ex.: "Actes 1". */
  titulo: string;
  /** Tempo estimado — ex.: "4 min de lecture" (capitalização normal). */
  tempoLeitura?: string;
  className?: string;
};

/**
 * Cabeçalho editorial do capítulo: título serifado e, por baixo,
 * "4 min de lecture" — igual em todas as versões e no painel do versículo.
 * Estilos em `.chapter-header*` (index.css).
 */
export function ChapterHeader({
  titulo,
  tempoLeitura,
  className = "",
}: ChapterHeaderProps) {
  return (
    <header className={`chapter-header${className ? ` ${className}` : ""}`}>
      <h1 className="chapter-header-title">{titulo}</h1>
      {tempoLeitura ? (
        <p className="chapter-header-meta">
          <span className="chapter-header-kicker">{tempoLeitura}</span>
        </p>
      ) : null}
    </header>
  );
}
